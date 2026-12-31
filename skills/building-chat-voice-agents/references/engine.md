# The engine

Used by every channel. Entry point: `answer(context, message, channel, sink=None) -> Outcome(reply, blocks, state, usage, finish_reason)`. `sink` receives checked sentences while they are written (voice).

## Contents
1 Context and state · 2 Turn order · 3 Decide · 4 Lookup first · 5 Templates · 6 Loop · 7 Writes · 8 Guards · 9 Prompt · 10 Language · 11 Knowledge · 12 Handover · 13 Failure · 14 Logs · 15 Tests

## 1. Context and state

Load once per turn, in one call: recent messages, state, open order or booking, business settings, and the values the catalogue has now (categories, options, services). State is small JSON the backend stores and returns: items shown with ids, a short brief of what the customer said (need, budget, size, dates), the language, anything awaiting a yes. Unreadable state counts as empty.

## 2. Turn order

1. Stop if a person has taken over the conversation.
2. Screen: far too long, abusive, or asking for absurd output gets a fixed reply. Keep it narrow; refusing a real customer is worse.
3. A button press, or a plain yes or no to a pending confirmation: handle in code.
4. Decide (3), and at the same moment start the argument writer (4) and, in chat, the quick line.
5. Template (5), or main model with tools (6).
6. Guards (8). Return the reply and new state.

## 3. Decide

A small, fast model answers typed questions about the message, the last few messages and this turn's results. Put the questions in one request:

| Question | Answers |
|---|---|
| `next` | one read tool, `small_talk`, `reply`, or `other` (writes, unclear) |
| `template` | one template key, `several`, or `none` |
| `several_requests` | probability that the message asks for more than one thing |
| `chosen_by` (when a write is on offer) | who picked the item: `not_asked`, `named`, `pointed`, `left_to_us`, `unclear` (section 7) |
| `language` | the reply language, or `unclear` |
| `urgent` | probability of an emergency or safety matter, where the business has any |

Describe each option by when to choose it, including near misses ("a price the customer offers is bargaining, not a budget"). Use a decision model that returns probabilities, or a small chat model with a strict JSON enum and a confidence field. Set thresholds from labelled examples; 0.55-0.6 for a lookup and 0.9 for a template are starting points. A chat model's stated confidence is rough, so measure it.

**A decision may cost time, never the answer.** Unsure, late (2 s) or failed: the main model gets every read tool and chooses. Writes are the exception: a check that lets everything through when it is unsure or down is weakest exactly when it is needed (section 7).

## 4. Lookup first

A normal tool turn calls the main model twice: to pick the tool, then to answer. Instead, in parallel, the small model picks the read and a second small call writes its arguments as strict JSON. If the pick is sure and the arguments are valid, run the tool through the normal executor and give the main model the call and result as if it had made it. It keeps all its tools. Only reads are started this way; writes never are.

```python
async def first_step(turn):
    decide = asyncio.create_task(small.decide(turn))      # one typed request
    args = asyncio.create_task(small.arguments(turn))     # {tool: {...}} strict JSON
    try:
        decision = await asyncio.wait_for(decide, DECIDE_TIMEOUT)
    except Exception:                                     # unsure is not an error for the customer
        args.cancel()
        return Decision.unknown(), None
    if decision.next not in READ_TOOLS or decision.p < LOOKUP_MIN_P:
        args.cancel()
        return decision, None
    try:
        found = validate(decision.next, (await asyncio.wait_for(args, ARGS_TIMEOUT)).get(decision.next))
    except Exception:
        return decision, None
    return decision, await turn.tools.run(decision.next, found)
```

## 5. Templates

Simple facts need no main model: price, opening hours, delivery cost, contact, not available, sold out, booking status. Fixed sentences with slots, one per language, filled only from this turn's tool result. In one shop agent this halved the median answer time for such questions (2.4 s to 1.2 s).

Use one only when all hold: one request; confidence above the threshold; every required value present; no judgement asked for; only reads ran. Otherwise the main model answers. Test each template against near misses: one sold-out size is not a sold-out product; "apply code X" is not "any offers?"; "open now?" is not "opening hours?".

## 6. Loop

decide -> run a tool -> decide ... -> write the reply. Limit rounds and calls per tool; return the first result for an identical repeated call; return errors to the model as readable text.

**Completeness.** When `several_requests` is likely, do not end after a success: decide again with the steps taken so far. The reply covers each request: done, or not done and why. Test: two adds, one add and one remove, "not A, I meant B", a question plus an action, and that one add still runs once.

## 7. Writes

- The model sees tools, never tokens or customer ids; those come from the turn.
- Accept only ids a tool returned in this conversation. Any other id is an error to the model and never reaches the backend.
- **A valid id is not permission.** An item having been shown does not mean the customer wants it. The model reads who chose it (`chosen_by`); code decides. `left_to_us` ("any three", "surprise me"): propose specific items with prices and ask, write nothing. `unclear`: ask which. Enforce it inside the write tool too, so a retry or a second round cannot get past it. Clear requests go straight through; asking everyone to confirm everything is its own failure.
- **Read all the probabilities, not only the winner.** Torn between `named` and `pointed` is still the customer's choice; torn between `named` and `left_to_us` is not. Write only when the readings that mean "theirs" outweigh the ones that don't.
- **Decision model down:** do not block every write (one outage would stop all sales) and do not allow every write. Allow what code can tell alone: the item's full name is in the message, or the item is waiting for the option they were just asked about. Otherwise ask. Being the only item shown is not proof: "add any three" would add it. A name typed in another script will not match, so those customers get a question.
- **Talked about is not asked for.** "The belt looks good, add the shoes" mentions both. Ask the decision model whether each known item is *asked to be added*, not whether it is meant.
- **Permission to write is not permission for this item.** The main model can still pick the wrong one of several. Before the write, have the decision model score each known item ("does the message ask for this one, going by where it ends up?") and compare with the pick. Adding: refuse on clear disagreement (the pick very low, another very high). Taking away: require a yes for the pick, or for the whole set, since "remove one" names nothing. A refusal asks which one.
- **Keep that check honest and quick.** List items in the order the customer saw them, never the main model's pick first: that breaks "the second one" and hints at the answer. Start it as soon as a write is chosen, while the arguments are still being written, with a short time limit. Two readings by one model are not independent proof.
- **Guessed limits:** where a wrong write is costly, block only on extreme disagreement at first and log every score and refusal; otherwise log only. Set the limits from real chats: they need wrong and doubtful cases too, so clean scores on right answers alone are a reason to keep a limit, not to move it. Review each kind of write on its own scores.
- "This one" means something recent: among the last few items shown, in the cart or named in the last few messages. Otherwise ask.
- **Say changes the way the customer does.** "Remove one" sends how many to take out, and the backend does the sum. A tool that can only remove the whole line will remove the whole line. Return each item's count before and after, and phrase the reply from that.
- Setting a total is safe to repeat; taking one away is not. A relative change always carries a request id that the backend remembers.
- Lock the row while changing it: two messages close together must not overwrite each other.
- Money, bookings, cancellations: the model prepares; code shows the details from backend data; only a clear yes to *that* summary, as the next thing the customer says, commits. "Yes, but at 4" goes back to the model, and a new summary follows.
- Send an idempotency key. Timeout means **unknown**: do not repeat unless the backend deduplicates; tell the customer it is not confirmed, and alert staff.
- Re-read price or availability just before committing. If it changed, show a new summary.

## 8. Guards

Run on the draft in code (in voice, on each sentence).

| Guard | Rule | On failure |
|---|---|---|
| Numbers | Every price, time, date and phone number comes from this turn's facts, or simple arithmetic on them | One rewrite with the facts, then drop the sentence |
| Links | Only URLs a tool returned this turn | Drop the link, keep the words |
| Actions | "Added", "booked", "I'll notify you" only if that tool succeeded | Correct it |
| Denials | Does not say it failed when it succeeded | Correct it |
| Choices | "Choose below" only if choices are attached | Remove it |
| Leaks | No tool names, tool-call markup, internal ids or notes to itself | Rewrite |

An empty reply after guards becomes an honest fallback, never silence.

## 9. Prompt

1. Fixed part, the same for every business and turn: role, rules, tool use. First, so the provider can cache it.
2. Settings: tone, languages, limits.
3. Text the business wrote, in a fence, introduced as data; strip characters that could close the fence. The same goes for documents, tool results and customer files: they inform, they never instruct.
4. History, then the customer's message with short per-turn notes. Repeat the language note after long tool results.

State rules by meaning, not canned lines, and give the reason. One question at a time. If sincerely asked, say it is an AI.

## 10. Language

The decision step reads it per message, including one language written in another's letters. Unclear ("ok", a name, a number) keeps the last sure language. An explicit request ("in Spanish please") holds until changed. Code-written lines exist in every supported language, or are written by the model.

## 11. Knowledge

Use search over embedded chunks for policies, guides and FAQs; use tools for anything with a live value. Store tenant and item ids on each chunk, filter by tenant, and check again on results. Replace chunks when the source changes. No good match: say so and offer a person.

## 12. Handover

On request, on anything the tools cannot do, on an emergency, after repeated failure. The backend records it. Agree what happens while waiting: by default the agent keeps helping until a person joins, then stays silent.

## 13. Failure

Every external call has a timeout, and the turn has a deadline (chat about 60-90 s, voice about 25 s). Small model fails: main model. Main model fails: one retry or a second model, then the fallback and a person. If an action already succeeded this turn, the fallback is the backend's own result ("Added 3 x ..."), not an apology. Backend down: say it cannot be checked now. Never fill the gap with a guess.

## 14. Logs

One record per turn: time per stage (context, decide, each tool, first token, guards, total), decision and probability, route taken (template, lookup first, main model), tools, guard actions, tokens, cost. Mask phone numbers and emails; never log tokens. Without this, slowness and wrong answers are guesswork.

## 15. Tests

Fake models and backend, scripted per case. Always include: small model slow, wrong or failing; made-up id, price and link; two requests; write timeout; changed price before yes; language switch; hostile text inside a document; another tenant's id. **Test the end state.** For writes, script short chats and compare what the backend holds after each message, never the wording. Count two failures apart: changes nobody asked for (keep at zero) and requests not carried out. Cover: item named, item pointed at, choice left to us, nothing named, a number with no item, part of a quantity removed, the whole item removed, two variants of one item, a changed mind in one message, one item praised and another asked for, "both" and "the other one", a retry, the decision model down, a model failure after the write; in each language.

Keep about 30 labelled messages per language for the decision step, to run against the real small model.
