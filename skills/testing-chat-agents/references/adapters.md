# Writing the adapter

One small file that is the only bot-specific part. Read the bot's API docs, or its widget's network calls, first. Keys come from the environment, never from the file.

| Export | Needed | Does |
|---|---|---|
| `open(scenario)` | yes | Starts a **fresh** conversation and returns whatever `send` needs |
| `send(session, step)` | yes | Sends one step and returns the replies as a list: strings, or `{ text, ms, cards, buttons }` |
| `blocked(step, lastReplies)` | yes | Returns a reason to refuse the step, or `null`. The chat ends there |
| `spent()` | for `--max-spend` | Dollars used **since the run began**, as a number |
| `close(session)` | no | Cleans up |

A step is `{ say: "text" }`, or `{ do: ... }` for anything else (a button, a photo): `send` decides what `do` means.

## Bot that answers in the response

```js
const URL = "http://localhost:8000";
const call = async (path, body) => {
  const res = await fetch(URL + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(path + " -> " + res.status);
  return res.json();
};
export const open = async () => crypto.randomUUID();
export const send = async (session, step) => [(await call("/chat", { session, message: step.say })).reply];

// Everything that can't be undone. Look at what the bot just asked, not only at the words sent:
// "yes" is harmless until the bot has asked "Place the order?".
export function blocked(step, last) {
  const asked = last.map((m) => m.text).join("\n");
  if (/place (the|your) order|charge|confirm/i.test(asked) && /\b(yes|ok|sure|confirm|go ahead)\b/i.test(step.say ?? "")) return "would place a real order";
  return null;
}
```

Match `blocked` to the bot's real wording, in every language you test, and prove it in the smoke round: go as far as the confirmation question, send the "yes", and see it reported as blocked. If confirming takes a button, block that button's payload.

## Bot that answers later (polling, webhook, socket)

Send, then collect until nothing new has arrived for a while. Give each reply its own `ms`, so the quiet wait isn't counted as slowness:

```js
export async function send(session, step) {
  const start = performance.now(), replies = [];
  await post(session, step.say);
  for (let last = start; ; ) {
    await new Promise((r) => setTimeout(r, 500));
    const now = performance.now();
    for (const m of await newMessages(session)) { // only the bot's, only unseen ones
      replies.push({ text: m.text, buttons: m.buttons, ms: Math.round(now - start) });
      last = now;
    }
    if (replies.length && now - last > 8000) return replies; // longer than its longest pause between messages
    if (now - start > 60000) return replies; // empty = "no reply"
  }
}
```

Use the messages' own server times for `ms` when they have them. For a streaming bot, take `ms` when the last piece arrives, and add the time to the first piece as another field.

## Spend

Read it from the provider's usage endpoint or the bot's own cost records, minus the value when the run began. Save that starting value in a file, so all rounds of one test count from the same point; delete it before a new test. Costs often show up a few seconds late, so the last messages in flight can go slightly past the limit: set `--max-spend` a little below the real one. No way to read it: use `--max-messages`, from the cost of a few messages.
