# The chat edge

Build after the engine works as text. It moves messages; it holds no business logic.

## 1. In

1. Verify the provider's signature, store the message, answer the webhook at once. Work happens after.
2. Ignore repeats by the provider's message id.
3. One turn at a time per conversation, held by a lock or unique row in the database if there is more than one process.
4. Messages that arrive during a turn are answered together by the next one. Do not add a fixed wait before the first turn; every customer would pay for it.
5. On restart, pick up stored messages nobody answered, up to an age limit.
6. If the channel only accepts replies within a time window, check it before sending.

## 2. Flooding

Limit turns per conversation per minute, counted in storage. Drop the same text sent many times in a row. Held messages get one short "on it" line at most once a minute, then one turn answers them all. Refused button taps do nothing or get one busy line.

## 3. Out

- **Quick line.** Started together with the decision step, by the small model: one short line, in the customer's language, about what is being checked. Send it only if it is ready first and the answer is still some way off (about 1 s). None for greetings, thanks or template answers. It holds no price, number, stock, result, promise or question; drop it if it does. Vary it. Keep it out of the stored history, but tell the model writing this turn's reply what was sent, so the reply carries on from it instead of saying it again.
- **The answer never waits for the quick line.**
- **Order.** Quick line, then reply, then cards; nothing from an older turn after a newer one.
- **Before sending,** check again that no person took over.
- **Streaming to a web page:** release text only after the guards pass it, a sentence at a time. Channels without streaming get the whole reply.
- Save the reply and state together, so the next turn never sees one without the other.

## 4. Cards and buttons

- Cards come from tool results, not model text. Show the items the reply presents, not everything found, and not ones already on screen.
- Taps go to code, not the model. Each carries its own id, works once and expires. A second tap while the first is processing does nothing.
- If an option is still missing (size, date), show choices; do not guess.
- A channel without buttons gets numbered text.

## 5. Photos and voice notes

Only if asked for. Fetch by safe rules: public addresses only, redirects checked, limits on size and time. Screen photos before use. A voice note is transcribed and becomes a normal text turn; that does not need the voice edge.

## 6. Measure

Message stored to quick line, and to full answer: median and slowest tenth, by route. Report both; a quick line hides slowness, it does not remove it.

## 7. Tests

Same message delivered twice; three messages in quick succession; message during a turn; double tap; expired button; quick line late, unsafe, or slower than the answer; person takes over mid-turn; restart with an unanswered message.
