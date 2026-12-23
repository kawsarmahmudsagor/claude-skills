---
name: debug-session
description: Systematic root-cause debugging for the user's Next.js + FastAPI + LLM apps (JewelAI/GemSketch, ApexChatAgent, AIProjectManagement). Use when the user pastes an error or stack trace, reports a regression, or says something "works locally but not on the hosted server/Docker/deploy". Also for React render loops ("Maximum update depth exceeded"), LLM responses that are empty/truncated/timing out, and 3D viewer/rendering glitches. Triggers on "[browser] ...error", "it's broken", "why does X happen", "works on local but not on server", "fix this bug".
metadata:
  type: project
  stack: next.js 16 / react 19 + fastapi/uv + openrouter/gemini + docker/self-hosted deploy
---

# Debug Session

Find the root cause before writing any fix. A fix you can't explain is a guess. The user's commit history shows plenty of "fix / new fix / fix working" chains; the aim is to break that pattern by getting it right the first time.

## Loop

1. **Collect the evidence.** Get the exact error text, the stack trace, which environment it happens in, and what changed recently (`git log --oneline -15`, `git diff deploy...HEAD --stat`). Don't guess from a summary; ask for the actual log line.
2. **Reproduce it**, or find the smallest reproduction. If you can't reproduce it, add targeted logging, not a speculative fix.
3. **Isolate it.** Bisect by layer (UI → API route → provider call) or by commit (`git bisect`) until one change explains every symptom.
4. **Fix it at the source.** Make the smallest change there. Don't catch-and-ignore the error, and don't add a `setTimeout` to paper over it.
5. **Verify.** Re-run the reproduction, and state what you ran and what you saw. If you can't verify, say so plainly.
6. **Explain.** Give the root cause in one or two sentences, then the fix. For a non-obvious cause, leave a short comment in the code explaining *why*, the way `generate/route.ts` does.

## Works locally, fails on the server

Compare the two environments side by side. Check these first:

| Suspect | Check |
|---|---|
| Env vars / keys | `.env.local` vs `.env.production.example` / the server's env; is the key present (`!!process.env.X`)? A saved per-user key overriding the env key? |
| Model ids | Same model string in both? A local-only tag (e.g. `#high`) reaching the provider? |
| Timeouts | Reverse proxy / Cloudflare / Next route `maxDuration` vs long LLM calls. Symptoms: `TypeError: terminated`, `SocketError: other side closed` |
| Body size | Large image uploads hitting proxy or Next body limits |
| Native / WASM deps | `sharp`, `heic-convert`, OpenSCAD WASM: is the Docker build image missing binaries or files under `public/`? |
| Build vs dev | `next dev --webpack` vs `next build` differences (server/client boundary, env inlined at build time) |
| DB | Migrations applied on the server? (`prisma migrate deploy` / `alembic upgrade head`) |

Read the server logs (`docker compose logs -f <service>`) before changing any code.

## Common patterns

- **"Maximum update depth exceeded"**: a `setState` inside a `useEffect` whose dependencies change on every render (a fresh object, array or function each time). Fix it by stabilising the dependency (`useMemo`/`useCallback`), comparing before calling set, or computing the value during render instead of in an effect.
- **Empty or truncated LLM output**: check `finishReason === "length"` and the reasoning-token count against the cap. Hand off to the `llm-model-tuning` skill.
- **Structured-output failures on reasoning models**: schema-enforced output and extended thinking can conflict. JewelAI handles this with a two-pass split (draft → format).
- **3D / material glitches (ThreeViewer)**: check the material's `transparent`, `depthWrite`, `side` and `renderOrder` settings and the environment map before tuning colour numbers. Change one variable at a time and screenshot each result.
- **Python async**: blocking calls inside `async def`, sessions shared between tasks, and SQLite/Chroma single-writer contention (see the `rag-pipeline` skill).

## Don't

- Don't make several speculative changes at once.
- Don't delete the logging or comments that record earlier investigations.
- Don't claim it's fixed without running the reproduction again.
