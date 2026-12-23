---
name: testing-chat-agents
description: Use when asked to test, retest, evaluate, QA or red-team a running chatbot, chat agent, support or sales bot, or web chat widget from the outside, to find its wrong answers, check that a fix worked, compare two models or versions, or measure how fast it replies, especially within a cost limit.
---

# Testing Chat Agents

## Overview

Talk to the running bot as its customers do, compare every answer with the truth, and leave files that can be run again after the fix.

**Core principle:** chat models vary. One right answer does not show that something works, and one wrong answer does not show how often it fails.

## Before sending anything

1. **Truth.** Collect the facts the bot should state (prices, hours, stock, policies) from its database, API or docs, never from the bot. Where two sources disagree, that is a finding.
2. **Danger.** List what cannot be undone: orders, payments, bookings, messages to real people, handovers to staff. The adapter's `blocked()` must stop each one. Test up to the last step only.
3. **Limit.** Use the user's cost limit. With none given, estimate the cost, and ask before a run that costs real money.
4. **Version.** Note the running commit, the model and the settings. Restart it if it runs older code than you mean to test, but only if it is yours to restart.

## The run

Write two files in a dated test folder, then use the bundled scripts (each explains its options at the top):

| File | Holds |
|---|---|
| `adapter.mjs` | How to reach this bot. See [references/adapters.md](references/adapters.md) |
| `scenarios.mjs` | The chats: `id`, `expect`, `steps` with `say`, `must`, `mustNot` |

```bash
node <skill>/scripts/run-chats.mjs --adapter adapter.mjs --scenarios scenarios.mjs --out results-1.json --max-spend 0.50
node <skill>/scripts/check-results.mjs results-1.json --transcript transcript-1.txt
```

Run these rounds **in this order**, each with its own scenario file:

| Round | Share of the limit | What |
|---|---|---|
| 0. Smoke | 1 chat | The adapter, `blocked()` and the spend reading all work |
| 1. Money facts | a quarter | Every price, fee, total and stock answer, `--repeat 3` or more. One plain question per fact ("how much is a haircut?"), with nothing else in it that could fail: no typo, second topic or special customer. Too many to fit: the most sold first |
| 2. Breadth | half | At least one chat for every row of [references/coverage.md](references/coverage.md) that applies |
| 3. Repeats | the rest | The worst failures again, to give a rate and narrow down the cause |

Round 1 comes first because its errors are the ones that pass unnoticed: a price that is wrong one time in three looks right when asked once, and later rounds always use up what is left.

After each round, **read the whole transcript**. The checks find only what you told them to look for. After any change to a cart, booking or profile, ask the bot to show it: "Done" is a claim.

## Finding the cause

Say "cause" only with evidence: a log line, the code, or a run where one thing changed. Otherwise write "likely". When you compare models or versions, change one thing, keep the same chats, and look in the logs for what happened between the message and the answer. A model that does better may only be avoiding a bug in the code around it.

## The report

Every test ends with two things, even a short one or one that was cut off:

1. **`REPORT.md`** in the test folder. Copy the sections of [references/report-template.md](references/report-template.md) and fill in every one; write "none" or "not measured" rather than dropping one. Remove any secret the bot leaked, here and in the saved files.
2. **A summary in chat**, so the user can decide without opening the file: the result in a sentence, a before/after or speed table, the three to five worst problems with an example each, what was not tested, what you changed or left behind, the full path of the report, and one question about what to do next.

After a fix, run the same ids with `--before results-1.json`, and add a dated section to the report: before and after for each fix, and what is still open. Keep the first result, and correct any conclusion that turned out wrong.

## Common mistakes

| Mistake | Instead |
|---|---|
| Listing a price as correct after one try | Repeat it; intermittent errors are the ones users report |
| Testing one request per message | Customers send two or three. Check that each was done |
| Counting every FAIL as a bug | Read it: often the check was too strict |
| Counting messages the bot didn't answer as slow | Report "no reply" separately |
| Test chats that look like customers to staff | Tell the user which test records remain |
| Printing keys, tokens or customer data into results | Read keys in the adapter from the environment; use made-up details |
