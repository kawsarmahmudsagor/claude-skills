---
name: llm-model-tuning
description: Change LLM model selection, output-token caps, reasoning effort, or provider/API-key wiring in the user's AI apps — especially JewelAI/GemSketch (Next.js + Vercel AI SDK + OpenRouter, two-pass "high" generation in src/app/api/generate/route.ts) and ApexChatAgent (Python, Gemini/OpenAI). Use when asked to raise/lower max output tokens, add or swap a model in the picker, change reasoning effort, give a pass its own token cap, switch to the already-configured OpenRouter key, or explain why a response came back empty/truncated (finishReason "length"). Triggers on "increase max output token to N", "does pass 2 have a different cap", "add model X", "use the openrouter key", "output is cut off".
metadata:
  type: project
  stack: vercel ai sdk (ai@6) + @openrouter/ai-sdk-provider + next.js route handlers; python gemini/openai clients
---

# LLM Model Tuning

Model and token settings are spread across several places. An edit that updates only one of them is the most common way to get this wrong. **Find every place first, then change them all together.**

## Step 1 — Find every place (always)

```bash
# TS / JewelAI
rg -n "maxOutputTokens|max_tokens|MAX_OUTPUT_TOKENS|reasoning|selectedModel|anthropic/|openai/|google/" src
# Python / ApexChatAgent
rg -n "max_output_tokens|max_tokens|MODEL|model=|VISION_MODEL|temperature" my-agent/src
```

List each hit before editing: which pass or call it controls, what its current value is, and whether it is set explicitly or falls back to a default. **A call with no cap is not uncapped.** The SDK or provider applies its own ceiling in silence, which in JewelAI was 65536.

## JewelAI / GemSketch map

| What | Where |
|---|---|
| Model picker list (ids + labels) | `src/types/index.ts` (two arrays; there are also commented-out entries) |
| Default model if none sent | `src/app/api/generate/route.ts` → `selectedModel = ... \|\| "anthropic/claude-sonnet-4"` |
| `#high` / `#medium` effort tag | `parseModelSelection()` in `route.ts`; the tag is local-only and stripped before calling OpenRouter. `workspace/[id]/page.tsx` maps it back to the display name |
| Two-pass "high" flow | `useTwoPassGeneration` in `route.ts`: **pass 1 = draft** (reasoning, no schema) → **pass 2 = format** (cheap, schema-enforced JSON) |
| Per-pass caps | `HIGH_EFFORT_DRAFT_MAX_OUTPUT_TOKENS`, `HIGH_EFFORT_FORMAT_MAX_OUTPUT_TOKENS` (both 100000) |
| Small utility call | the Haiku call with `max_tokens: 30` (a raw `fetch` to OpenRouter, separate from the SDK) |
| Refine loop | `MAX_REFINE_ITERATIONS` |
| API key resolution | `process.env.OPENROUTER_API_KEY`, overridden by the user's saved `settings.openrouterKey` (the `/api/settings` route) |
| Usage logging | the `onFinish` logger records input/output/reasoning tokens, `finishReason`, and `costUsd` from the OpenRouter provider metadata |

The long comments above the cap constants record *why* each value was chosen: 120000 caused Cloudflare "terminated" / "other side closed" timeouts on long high-effort runs. **Read them and update them** whenever you change a value. Don't delete the history.

## Rules

- **Each pass gets its own cap.** When asked "does pass 2 have a different cap?", answer from the code (constant name and value), then change only what was asked.
- **Stay under the model's real limit.** Look up the current max output for the model with the `claude-api` skill (for Anthropic models) or OpenRouter's model page. Don't answer from memory. If the requested value is above the limit, say so and ask before going ahead.
- **A higher cap means longer requests.** Very large caps on reasoning models can hit upstream or proxy timeouts, so mention this whenever a cap goes up a lot.
- **Adding a model:** add it to the picker array in `src/types/index.ts` using the exact OpenRouter id. Use a `#effort` suffix only when the effort flow should apply, and check that `parseModelSelection` accepts the suffix.
- **Switching the key or provider:** reuse the existing resolution (env var → saved setting). Never hard-code a key, and never log one. Logging whether a key exists (`!!key`) is fine.
- **Debugging a truncated or empty answer:** look at `finishReason` and the reasoning-token count first. If `reasoningTokens ≈ outputTokens ≈ cap`, reasoning used up the whole budget: raise the cap or lower the effort.

## Checklist

- [ ] Found every model and cap location; listed them before editing
- [ ] Changed every place the request applies to (e.g. both passes, if asked)
- [ ] New value is within the model's documented limit
- [ ] Rationale comments next to the constants updated
- [ ] `npm run lint` / type-check passes; tested one generation and checked `finishReason` and the token counts in the usage log
