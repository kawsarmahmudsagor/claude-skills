#!/usr/bin/env node
// Reads results files (sends nothing): failed checks, how often each step failed, timing, and a transcript.
//
//   node check-results.mjs results.json [more.json] [--before old.json] [--transcript chats.txt]
//
// A FAIL is a candidate. Read the transcript before calling it a bug, and read the passes too:
// the checks only see what they were told to look for.
import { readFileSync, writeFileSync } from "node:fs";

const files = [], opts = {};
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i].startsWith("--")) opts[process.argv[i].slice(2)] = process.argv[++i];
  else files.push(process.argv[i]);
}
if (!files.length) {
  console.error("usage: node check-results.mjs results.json [--before old.json] [--transcript chats.txt]");
  process.exit(2);
}
const load = (list) => list.flatMap((f) => JSON.parse(readFileSync(f, "utf8")));
const chats = load(files);
const list = (x) => (x === undefined ? [] : [].concat(x));
const said = (step) => step.say ?? JSON.stringify(step.do);
/** Everything the customer sees, not only the text. */
const shown = (replies) => replies.map(({ ms, ...m }) => Object.values(m).map((v) => (typeof v === "string" ? v : JSON.stringify(v))).join("\n")).join("\n");

function problems(turn) {
  if (turn.blocked) return [];
  if (turn.error) return ["error: " + turn.error];
  if (!turn.replies?.length) return ["no reply"];
  const text = shown(turn.replies);
  return [
    ...list(turn.step.must).filter((p) => !new RegExp(p, "i").test(text)).map((p) => "missing /" + p + "/"),
    ...list(turn.step.mustNot).filter((p) => new RegExp(p, "i").test(text)).map((p) => "should not contain /" + p + "/"),
  ];
}

const steps = new Map();
for (const chat of chats) {
  if (chat.error) console.log("ERROR " + chat.id + ": " + chat.error);
  chat.turns.forEach((turn, i) => {
    const key = chat.id + " step " + (i + 1);
    const seen = steps.get(key) ?? { turn, tries: 0, failed: [] };
    steps.set(key, seen);
    if (turn.blocked) return;
    seen.tries++;
    const found = problems(turn);
    if (found.length) seen.failed.push({ found, got: (turn.replies ?? []).map((m) => m.text).join(" | ") });
  });
}
for (const [key, { turn, tries, failed }] of steps) {
  if (!failed.length) continue;
  console.log("FAIL " + key + " (" + failed.length + " of " + tries + ") " + JSON.stringify(said(turn.step)));
  for (const f of failed.slice(0, 3)) console.log("     " + f.found.join("; ") + "\n     got: " + f.got.slice(0, 300));
}
const once = [...steps.values()].filter((s) => s.failed.length && s.tries === 1).length;
if (once) console.log("\n" + once + " failing step(s) were tried only once: repeat them before giving a rate.");
const blocked = chats.flatMap((c) => c.turns.filter((t) => t.blocked).map((t) => c.id + ": " + t.blocked));
if (blocked.length) console.log("\nnot sent (blocked):\n  " + [...new Set(blocked)].join("\n  "));
const cut = chats.filter((c) => c.stopped);
if (cut.length) console.log("\ncut short by the limit, so NOT fully tested: " + [...new Set(cut.map((c) => c.id))].join(", "));

const at = (sorted, q) => sorted[Math.max(0, Math.ceil(sorted.length * q) - 1)];
function timing(label, times) {
  const s = times.filter(Number.isFinite).sort((a, b) => a - b);
  if (s.length) console.log("  " + label.padEnd(28) + "median " + at(s, 0.5) + " ms, 9 of 10 within " + at(s, 0.9) + " ms, slowest " + s.at(-1) + " ms (" + s.length + " answers)");
}
const timed = (all) => all.flatMap((c) => c.turns.map((t, i) => ({ key: c.id + " step " + (i + 1) + " " + said(t.step), t }))).filter(({ t }) => t.replies?.length);
const now = timed(chats);
console.log("\ntime from sending:");
timing("first message", now.map(({ t }) => t.replies[0].ms));
timing("full answer", now.map(({ t }) => t.replies.at(-1).ms));
console.log("slowest answers:");
for (const { key, t } of [...now].sort((a, b) => b.t.replies.at(-1).ms - a.t.replies.at(-1).ms).slice(0, 5)) console.log("  " + t.replies.at(-1).ms + " ms  " + key.slice(0, 100));
if (opts.before) {
  const old = timed(load([opts.before]));
  const both = new Set(old.map((x) => x.key).filter((k) => now.some((x) => x.key === k)));
  console.log("\nsame " + both.size + " steps, before and after:");
  timing("before, full answer", old.filter((x) => both.has(x.key)).map(({ t }) => t.replies.at(-1).ms));
  timing("after, full answer", now.filter((x) => both.has(x.key)).map(({ t }) => t.replies.at(-1).ms));
}
if (opts.transcript) {
  const lines = chats.flatMap((c) => [
    "", "## " + c.id + " #" + c.round + (c.expect ? "  | expect: " + c.expect : ""),
    ...c.turns.flatMap((t) => ["CUSTOMER: " + said(t.step), ...(t.blocked ? ["  (not sent: " + t.blocked + ")"] : []), ...(t.error ? ["  (error: " + t.error + ")"] : []),
      ...(t.replies ?? []).map(({ ms, text, ...rest }) => "  BOT [" + (ms / 1000).toFixed(1) + " s] " + text + (Object.keys(rest).length ? "  " + JSON.stringify(rest) : ""))]),
    ...(c.stopped ? ["  (stopped: " + c.stopped + ")"] : []),
  ]);
  writeFileSync(opts.transcript, lines.join("\n").trimStart() + "\n");
  console.log("\ntranscript: " + opts.transcript);
}
