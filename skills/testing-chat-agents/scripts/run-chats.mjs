#!/usr/bin/env node
// Holds scripted conversations with any chatbot and records every turn with its timing.
//
//   node run-chats.mjs --adapter adapter.mjs --scenarios scenarios.mjs --out results.json
//        (--max-spend <usd> | --max-messages <n>)  [--only id,id] [--concurrency 3] [--repeat 1]
//
// The adapter is the only bot-specific part: see references/adapters.md.
// A limit is required. With --max-spend the adapter must export spent() (dollars used since the run began).
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const opts = {};
for (let i = 2; i < process.argv.length; i += 2) {
  const [flag, value] = [process.argv[i], process.argv[i + 1]];
  if (!flag.startsWith("--") || value === undefined) fail("bad option: " + flag);
  opts[flag.slice(2)] = value;
}
const known = ["adapter", "scenarios", "out", "max-spend", "max-messages", "only", "concurrency", "repeat"];
for (const k of Object.keys(opts)) if (!known.includes(k)) fail("unknown option --" + k);
for (const k of ["adapter", "scenarios", "out"]) if (!opts[k]) fail("--" + k + " is required");
const number = (k, min) => {
  if (opts[k] === undefined) return null;
  const n = Number(opts[k]);
  if (!(n >= min)) fail("--" + k + " must be a number of at least " + min);
  return n;
};
const maxSpend = number("max-spend", 0), maxMessages = number("max-messages", 1);
const concurrency = number("concurrency", 1) ?? 3, repeat = number("repeat", 1) ?? 1;
if (maxSpend === null && maxMessages === null) fail("give --max-spend or --max-messages");

const load = (p) => import(pathToFileURL(resolve(p)).href);
const bot = await load(opts.adapter);
for (const f of ["open", "send", "blocked"]) if (typeof bot[f] !== "function") fail("the adapter must export " + f + "()");
if (maxSpend !== null && typeof bot.spent !== "function") fail("--max-spend needs the adapter to export spent()");
let { scenarios } = await load(opts.scenarios);
const ids = scenarios.map((s) => s.id);
const twice = ids.find((id, i) => !id || ids.indexOf(id) !== i);
if (twice !== undefined || ids.includes(undefined)) fail("every scenario needs its own id: " + twice);
if (opts.only) {
  const wanted = opts.only.split(",");
  const missing = wanted.filter((id) => !ids.includes(id));
  if (missing.length) fail("no such scenario: " + missing.join(", "));
  scenarios = scenarios.filter((s) => wanted.includes(s.id));
}

function fail(message) {
  console.error(message);
  process.exit(2);
}

let sent = 0, stopped = null, gate = Promise.resolve();
/** One at a time, so parallel chats can't pass the limit together. */
function mayContinue() {
  const turn = gate.then(async () => {
    if (stopped) return false;
    if (maxMessages !== null && sent >= maxMessages) stopped = "message limit reached (" + sent + ")";
    if (!stopped && maxSpend !== null) {
      const usd = Number(await bot.spent()); // a failed check throws and ends the run: never spend blind
      if (!Number.isFinite(usd)) throw new Error("spent() did not return a number");
      if (usd >= maxSpend) stopped = "spend limit reached ($" + usd + ")";
    }
    if (stopped) console.log("STOP: " + stopped);
    else sent++;
    return !stopped;
  });
  gate = turn.catch((e) => {
    stopped = "limit check failed: " + e.message;
  });
  return turn;
}

async function chat(scenario, round) {
  const log = { id: scenario.id, round, title: scenario.title, expect: scenario.expect, turns: [] };
  let session, last = [];
  try {
    session = await bot.open(scenario);
    for (const step of scenario.steps) {
      const reason = await bot.blocked(step, last);
      if (reason) {
        // The steps after it depend on it, so the chat ends here.
        log.turns.push({ step, blocked: String(reason) });
        break;
      }
      if (!(await mayContinue())) {
        log.stopped = stopped;
        break;
      }
      const turn = { step, sentAt: new Date().toISOString() };
      log.turns.push(turn);
      const start = performance.now();
      try {
        const messages = (await bot.send(session, step)) ?? [];
        const took = Math.round(performance.now() - start);
        turn.replies = messages.map((m) => (typeof m === "string" ? { text: m } : m)).map((m) => ({ ...m, ms: m.ms ?? took }));
        last = turn.replies;
      } catch (e) {
        turn.error = e.message;
        break;
      }
      console.log("[" + scenario.id + "#" + round + "] " + JSON.stringify(step.say ?? step.do).slice(0, 60) + " -> " + (turn.replies.length ? turn.replies.at(-1).ms + " ms" : "NO REPLY"));
    }
  } catch (e) {
    log.error = e.message;
  } finally {
    if (session !== undefined && bot.close) await bot.close(session).catch((e) => (log.closeError = e.message));
  }
  return log;
}

const jobs = [];
for (let round = 1; round <= repeat; round++) for (const s of scenarios) jobs.push([s, round]);
const results = new Array(jobs.length);
const save = () => writeFileSync(opts.out, JSON.stringify(results.filter(Boolean), null, 2));
let next = 0;
await Promise.all(
  Array.from({ length: Math.min(concurrency, jobs.length) }, async () => {
    while (next < jobs.length && !stopped) {
      const i = next++;
      results[i] = await chat(...jobs[i]);
      save(); // after every chat, so an interrupted run keeps what it paid for
    }
  }),
);
save();
const done = results.filter(Boolean).length;
console.log("chats: " + done + " of " + jobs.length + ", messages sent: " + sent + (stopped ? ", stopped early: " + stopped : "") + ", saved to " + opts.out);
