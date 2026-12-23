# REPORT.md template

Write for someone who was not there: short sentences, no internal names without an explanation. Every count comes from the results files. Replace the text in angle brackets and leave out this line and the one above.

```markdown
# <Bot> test: <what was tested> (<date>)

**Result:** <one or two sentences: is it good enough, and what must be fixed first>

| | |
|---|---|
| Spent | <$ used> of <$ limit> (about <$> per answer) |
| Size | <n> chats, <n> answers |
| Version | <commit, or "unknown"> |
| Models | <main model and settings, others> |
| Safety | <what was never done: no order confirmed, no payment opened> |
| Changed during the test | <settings, data, restarts, or "nothing"> |

**Read before comparing:** <anything else that changed since the last test, and how few tries some counts rest on>

---

## 1. Speed

| Full answer | <Before> | Now |
|---|---|---|
| Median | | |
| 9 of 10 within | | |
| Slowest | | |

First message: <median>. <Which questions are slow, and what they share. With logs: a table of where the time goes.>

---

## 2. Problems to fix

| # | Severity | Problem | Seen |
|---|---|---|---|
| 1 | High | <in the customer's terms> | <x of y> |

### 1. <Problem> (<severity>)
- **Customer:** "<exact words>"
- **Bot:** "<exact words>"
- **True:** <the fact, and where it comes from>
- **Cause:** <with the evidence, or "Likely cause:", or "not known">
- **Fix:** <smallest change that would solve it>
- **Until then:** <a setting that avoids it, if there is one>

<One section per problem. Small ones go together in a last list.>

---

## 3. Earlier problems

| Status | Problems |
|---|---|
| Fixed in every try | |
| Partly fixed | |
| Not fixed | |

<First test: "This is the first test.">

---

## 4. What worked

| What | Tries |
|---|---|
| | <x of x, or "once"> |

## 5. Not tested

<Everything blocked, skipped, or cut short by the limit, and why.>

## 6. Suggested order

1. <Fix first, and why>

## 7. Run it again

<Folder, exact commands, what each file holds, how to reset the spend count, and which test records are left in the system.>
```

Severity: **High** = a customer loses money, gets a wrong order, or private data or secrets leak, or is turned away wrongly. **Medium** = wrong or missing answer they can recover from. **Low** = wording, looks.
