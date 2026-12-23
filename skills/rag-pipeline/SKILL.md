---
name: rag-pipeline
description: Set up or extend a retrieval-augmented-generation pipeline in the user's LlamaIndex + Chroma stack (as in ApexChatAgent my-agent/src/rag/). Use when adding a knowledge source, crawling web/product pages, ingesting & chunking documents, generating text or image embeddings (Gemini gemini-embedding-001 / OpenAI / CLIP), configuring the Chroma vector store, tuning retrieval (top-k, source filters), or building an "answer only from RAG / grounded, no tool calls" chat mode. Triggers on "add a RAG source", "crawl this site", "ingest these docs", "set up embeddings/vector store", "bot should only answer from the knowledge base".
metadata:
  type: project
  stack: llama-index + chroma + gemini/openai embeddings + fastembed(CLIP)
---

# RAG Pipeline

Build retrieval the way ApexChatAgent already does it. The reference implementation lives in `my-agent/src/rag/`; **read the relevant module before changing it** and follow its idioms.

## Layout of `src/rag/`

| File | Role |
|---|---|
| `config.py` | Embedding provider/model, `COLLECTION_NAME`, chroma dir defaults |
| `ingestion.py` | Load + chunk documents, attach metadata, embed (with retry) |
| `index.py` | Chroma-backed LlamaIndex index (`get_index`) |
| `retrieval.py` | `retrieve_scored(...)` — top-k, source filtering, dedup |
| `crawler.py` | SSRF-safe breadth-first web crawler for `link` sources |
| `product_scraper.py` | Extract product fields from retailer pages |

Persistence: Chroma is embedded (SQLite-backed, **single writer**) under `storage/chroma/` (`CHROMA_DIR`). The only writer is the embedding job queue in `apex/jobs/` — never write to Chroma from a request handler; enqueue a job.

## The flow

```
source (link | file | image) → crawl/load → chunk → embed → Chroma → retrieve (top-k, filtered) → inject into LLM context
```

### 1. Ingestion & chunking — `ingestion.py`

Uses LlamaIndex (`SimpleDirectoryReader`, `run_transformations`, `MarkdownNodeParser` + `SentenceSplitter(chunk_size=512, chunk_overlap=50)`). Every chunk carries metadata keys so it can be filtered and deleted per-source:

- `RAG_SOURCE_ID_KEY = "rag_source_id"` — the `rag_sources` row it belongs to
- `RAG_SOURCE_PAGE_ID_KEY = "rag_source_page_id"` — the specific crawled page

Ingestion is **idempotent**: delete-then-insert by `rag_source_id`. Wrap every embedding/LLM call in the existing `_retry_on_transient_error` helper (exponential backoff on 500/502/503/504/UNAVAILABLE). Supports `.pdf/.txt/.docx/.xlsx` (pdfplumber / docx2python / openpyxl); `.xlsx` Q&A spreadsheets (Bengali/Banglish) are a special case — check `ingestion.py` before touching it.

### 2. Embeddings — `config.py`

```python
EMBEDDING_PROVIDER = "google"            # or "openai"
EMBEDDING_MODEL = "gemini-embedding-001" # reuses GOOGLE_API_KEY
# OpenAI alt: "text-embedding-3-small"
```

- **Text**: Gemini `gemini-embedding-001` (default) or OpenAI.
- **Images**: describe with the vision model (`VISION_MODEL`, e.g. `gemini-2.5-flash`) → embed the description; product images additionally use a local **fastembed CLIP** model (no API key) for visual re-rank.
- Changing the embedding model is a migration event — existing vectors must be re-embedded. Don't mix models in one collection.

### 3. Vector store — `index.py`

Chroma collection `COLLECTION_NAME` (e.g. `"knowledge_base"`); products live in a **separate** collection. Build via `get_index(chroma_dir, api_key=...)`. Respect the single-writer rule (`chroma_write_lock`).

### 4. Retrieval — `retrieval.py`

```python
async def retrieve_scored(
    query: str,
    collection: str = COLLECTION_NAME,
    top_k: int = 3,
    rag_source_ids: Iterable[str] | None = None,  # metadata filter
) -> list[ScoredChunk]: ...
```

Conventions: default `top_k=3`; over-fetch (`_DEDUP_CANDIDATE_MULTIPLIER = 4`, min 20) then dedup near-identical chunks; return similarity **scores** so callers can make escalation/fallback decisions; filter by `rag_source_ids` to scope a bot to selected sources. Two entry points: `search_knowledge_base` (voice agent) and `retrieve_scored` (chat pipeline).

### 5. Crawling — `crawler.py`

Breadth-first, `DEFAULT_MAX_DEPTH`/`DEFAULT_MAX_PAGES` (capped), driven by env `CRAWL_MAX_DEPTH/PAGES/TIMEOUT`. **Every fetch goes through `safe_fetch` (`apex.security.net`)** — rejects private/loopback/redirect-to-internal (SSRF) — and **every page through `parse_html` (`apex.security.sanitize`)** — strips scripts/styles/iframes before text extraction. Tracking params (`gclid`, `fbclid`, …) are normalized out of URLs. Never bypass these guards.

Product pages → `product_scraper.py` → `Product`/`ProductImage` rows with: `slug`, `name`, `subtitle`, `description`, `category`, `gender`, `brand_line`, `base_price`/`sale_price`/`currency`, offer fields, images (with CLIP embeddings), `source_url`.

### 6. "Answer only from RAG" / grounded mode

Grounding is enforced in the **service/prompt layer**, not the retriever:
- Retrieve, then inject chunks as context using the existing `wrap_rag_context` (marks it `untrusted_context` to resist prompt injection).
- The voice agent injects RAG as a **system message rather than a tool call** (documented workaround for a `livekit-plugins-google` bug) — see `chat_service` / `agent.py`.
- To forbid tool calls and answer purely from retrieved context, set the grounding rule in the system prompt (`GUARDRAILS` / `build_system_prompt`) and gate on retrieval scores (low top score → fallback/escalate rather than hallucinate).

## Checklist

- [ ] Read the specific `rag/` module before editing
- [ ] Chunks tagged with `rag_source_id` (+ page id); ingestion idempotent (delete-then-insert)
- [ ] Embedding/LLM calls wrapped in `_retry_on_transient_error`
- [ ] Writes go through the job queue, not request handlers (single-writer Chroma)
- [ ] Crawler uses `safe_fetch` + `parse_html` (no SSRF/sanitize bypass)
- [ ] Retrieval returns scores; source filtering applied; grounding enforced in the prompt layer
