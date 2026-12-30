---
name: building-chat-voice-agents
description: Use when asked to build, design, architect or extend a chatbot, chat agent, voice agent, phone or call assistant, support, sales or booking bot, or "an AI agent customers can talk to", for any business; also when adding voice to an existing chat agent or chat to an existing voice agent, or when such an agent is slow, invents facts, or drops part of a request.
---

# Building chat and voice agents

One **engine** decides and answers. **Channels** (chat, voice) are thin edges around it. The backend owns every fact and every change; models choose and phrase; code checks.

## 1. Scope: decide first, say it in one line

| The user asked for | Build | Read |
|---|---|---|
| Chat only (chatbot, web chat, WhatsApp, Messenger) | Engine + chat edge. No speech code, settings or packages | [engine](references/engine.md), [chat](references/chat.md) |
| Voice only (voice agent, phone, calls) | Engine + voice edge. No chat endpoints, widgets or message queue | [engine](references/engine.md), [voice](references/voice.md) |
| Both, or neither is named | Engine once, then chat edge, then voice edge | all three |

- Voice-only still needs the whole engine. Give it a text entry point for tests; that is not a chat channel.
- One side already exists: reuse its engine. If the logic is tangled into the channel, move it out first, with its tests passing. Never write a second set of prompts, tools or guards.
- Leave the other edge out, and name it as left out. Do not leave stubs.

## 2. Find out before designing

Read the project first; ask only what it cannot tell you: what customers want done; the backend's API (reads, writes, errors, whether writes accept an idempotency key); which actions cost money or cannot be undone; languages; channels; one business or many; when a person takes over; limits on cost and data. If nobody can answer, choose the safe option and write it down as an assumption.

Follow the project's stack. With none: Python, FastAPI, Pydantic, an OpenAI-compatible model client; for voice, LiveKit Agents with Silero VAD. These libraries change fast: check the current docs before writing code against them.

## 3. The shape

```
chat edge   message -> store, dedupe, batch -> ENGINE -> quick line, reply, cards
voice edge  audio -> VAD -> STT -> turn gate -> ENGINE -> sentence check -> TTS -> audio

ENGINE   context -> screen -> DECIDE (small model) -> lookup | template | main model + tools
         -> loop until every request is done -> guards -> reply + new state
BACKEND  facts, prices, stock, bookings, orders, messages, state
```

The engine is stateless: context and state in, reply and new state out.

## 4. Required parts

Copy this table into ARCHITECTURE.md with a third column: the file and test that prove it, or "not needed because ...". An empty cell means not finished.

| # | Part | Scope |
|---|---|---|
| E1 | Facts only from live tools; none in the prompt or config | all |
| E2 | Decision step: a small model with typed answers, not word lists, reads meaning | all |
| E3 | Sure lookup runs before the main model, its arguments written in parallel | all |
| E4 | Templates: fixed sentences filled with facts, no main model | all |
| E5 | Every request in one message is done, or said not to be | all |
| E6 | Writes: valid ids only, the customer's own choice, confirmation in code, idempotent, unknown outcome handled | all |
| E7 | Guards: numbers, links, claims of actions, leaked internals | all |
| E8 | Language chosen per message, kept when unclear | all |
| E9 | Prompt order: fixed part first (cacheable), business text fenced as data | all |
| E10 | Deadlines, and a fallback for each step | all |
| E11 | Time per stage, tokens and cost logged per turn; no secrets or raw personal data | all |
| E12 | Handover to a person | all |
| E13 | Knowledge search for long free text | if there are documents |
| E14 | Every read, write and limit scoped to one tenant | if many businesses |
| C1 | Dedupe, one turn at a time per conversation, batching, flood limits | chat |
| C2 | Quick first line when the answer is slow | chat |
| C3 | Buttons and cards handled in code | chat, if used |
| V1 | Turn gate: ignores noise, other people and "uh-huh" | voice |
| V2 | Reply spoken sentence by sentence, each checked first | voice |
| V3 | Filler line, and a fast route for small talk | voice |
| V4 | Interruption: go quiet at once, then judge; remember only what was heard | voice |
| V5 | Context held in memory; saves in the background, in order | voice |
| V6 | Numbers, dates and codes made speakable; spoken digits read back | voice |
| V7 | Greeting, silence, time limit, goodbye, one end event | voice |
| V8 | Speech failure: backup provider, then a person | voice |

## 5. Build order

1. ARCHITECTURE.md: scope, assumptions, diagram, backend calls, the table above, what is left out.
2. Interfaces and fakes: main model, small model, backend, speech. No test makes a paid call.
3. Engine, test first, in the order of [engine.md](references/engine.md). Drive it as text.
4. The edge or edges.
5. Real adapters: at least one for every outside service, so the agent can be tried for real. A voice agent needs a working audio path (room, VAD, STT, TTS), not only interfaces; a chat agent needs one channel. No provider chosen: use the defaults above and say so. Packages or access not allowed: say which adapters are missing. An adapter not run against the real service is reported as untested.
6. With the user's agreement on cost, test with real models. **REQUIRED SUB-SKILL:** testing-chat-agents, if installed. Offline tests prove the pipeline, not the answers.

Finish by telling the user what was built, what was left out, which assumptions to check, and what has only run against fakes.

## 6. Mistakes that look fine in a demo

| Mistake | Instead |
|---|---|
| Word lists or regex deciding what the customer wants | Decision model (E2). Regex is for formats: money, links, phone numbers. A safety list may add to the model, never replace it |
| A new prompt rule for every odd request ("add three random ones") | One check in front of the write: is this the customer's own choice? ([engine](references/engine.md) section 7) |
| Judging tests by the wording of the reply | Compare what the backend holds after each message ([engine](references/engine.md) section 15) |
| "I'm not sure" after an action that worked, because the model failed on the reply | Send the backend's own result |
| Ending the turn after the first successful action | Ask whether every request is done (E5) |
| "Out of stock" or "fully booked" for one option | Say which option, and list the ones available |
| A template answers a message with two requests, or a judgement question | Template only for one plain request, with high confidence |
| Quick line or filler that promises or answers | It says only what is being checked |
| Business "About" text used as the list of what is sold | The catalogue tool is the truth |
| Speed added by skipping a step | Run steps in parallel, stream, or answer without the model |
| Separate voice prompt with its own rules | Same engine plus a short note on speaking style |
| Blaming the model for a failure | Read that turn's log first |
