---
name: architecture-doc
description: Generate or refresh a project's architecture / design documentation in the user's established house style — section-numbered outline (§1, §2…), module-layout tree, data-model tables with constraints, REST API surface, a "Where do I find…?" lookup table, and Mermaid flow diagrams. Use when asked to write or update ARCHITECTURE.md, DESIGN.md, or DEPLOYMENT.md, document the system design, or explain how a codebase fits together. Triggers on "document the architecture", "write/update ARCHITECTURE.md or DESIGN.md", "explain the system design", "onboarding doc for this repo".
metadata:
  type: project
  reference_docs: ApexChatAgent/ARCHITECTURE.md, ApexChatAgent/DEPLOYMENT.md, AIProjectManagement/backend/DESIGN.md
---

# Architecture Doc

Produce architecture docs that match the user's existing ones. Before writing, **read the closest reference doc** and mirror its structure and tone:

- `ApexChatAgent/ARCHITECTURE.md` — deep code-oriented guide (feature subsystems, end-to-end request trace, "Where do I find…?" table, Mermaid diagram).
- `AIProjectManagement/backend/DESIGN.md` — backend design spec (module layout, data-model tables, REST surface, job queue, milestones).
- `ApexChatAgent/DEPLOYMENT.md` — ops briefing (containers, ports, env vars, network gotchas, redeploy-survival data).

Docs are **derived from the code**: explore the real modules/models/routers and document what exists — never invent structure.

## House style (non-negotiable)

- **Numbered sections** `§1, §2, …` with `§2.1` sub-sections. Open with a one-paragraph intro that cross-links sibling docs (README / DEPLOYMENT / RESEARCH).
- **File paths with line ranges** in prose (e.g. `run_turn` in `chat_service.py` L625-832) so a reader can jump straight there.
- **Decision rationale**, not just description — say *why* a choice was made and note known workarounds/bugs.
- Conversational-but-precise tone; concrete over abstract.

## Standard section set (adapt to the project)

1. **Big Picture** — the parts (backend / frontend / infra), which processes run, how they're gated (Compose profiles).
2. **Module layout** — a directory tree with inline purpose comments per folder (mirror DESIGN.md §1).
3. **Data model** — one table per entity: columns, types, nullability, constraints, storage strategy (e.g. rich-text `{field}_html` + `{field}_text` pairs, `bytea` blobs, files on disk). Document relationships inline (1:N, M:M via association table, cascade rules, shared status enums). Explicit ER diagrams are optional — inline relationships are the norm here.
4. **REST API surface** — routes grouped by resource under the version prefix (`/api/v1`), with request/response shapes and status codes.
5. **Subsystem deep-dives** — one section per major subsystem (RAG, LLM providers, job queue, system prompt, chat turn lifecycle, export, auth). Trace the end-to-end path with numbered steps and file references.
6. **Configuration & environment** — where settings/env live (root `.env`, backend `settings.py`, frontend `.env.local`) and how they flow.
7. **Security** — upload validation, encryption at rest (Fernet), SSRF closure, prompt-injection mitigation.
8. **Quick Reference — "Where do I find…?"** — a two-column table mapping common questions to file paths. High value; always include for code-oriented docs.

For a DEPLOYMENT-style doc instead: What/stack → containers table → Mermaid comms diagram → build & run → env vars (grouped) → ports table + network gotchas → redeploy-survival data → pre-exposure checklist.

## Diagrams

Use **Mermaid** flowcharts for how components talk (browser → frontend → api/livekit → db/chroma), matching the arrows/labels style in ARCHITECTURE.md §2 and DEPLOYMENT.md §02. ASCII trees for module layout.

## Process

1. Identify the doc type (code-architecture vs backend-design vs deployment) and open the matching reference.
2. Explore the code: module tree, models (→ data-model tables), routers (→ API surface), services (→ subsystem traces), settings/compose/env.
3. Draft the numbered outline; confirm it covers the real subsystems before filling in.
4. Write section by section with file:line references and rationale.
5. End with the "Where do I find…?" table (code docs) or pre-exposure checklist (deployment docs).

## Checklist

- [ ] Read the matching reference doc and mirrored its structure/tone
- [ ] Numbered `§` sections; intro cross-links sibling docs
- [ ] Module-layout tree with inline purpose comments
- [ ] Data-model tables with constraints + inline relationships
- [ ] File:line references throughout; rationale, not just description
- [ ] Mermaid comms diagram; "Where do I find…?" table (or deployment checklist)
- [ ] Everything reflects code that actually exists
