# The voice edge

Audio in, engine, audio out. Use separate speech-to-text and text-to-speech around the engine: every sentence can then be checked before it is heard. Speech-to-speech models speak before code can check; choose one only if the user accepts that.

## 1. Processes

- **API process:** starts and ends calls, creates the room, gives out join tokens. Never touches audio.
- **Worker process:** one job per call: listen, engine, speak.
- **Phone line, if any:** a bridge that joins the caller to the room. 8 kHz mu-law, 20 ms frames; resample; on interruption clear the audio already queued at the provider. Browser calls need none of this, so build it only for phone calls.
- Cap calls at once, per business and in total.

## 2. One turn

1. VAD hears the end of speech; STT gives the words.
2. The gate (3) accepts or drops the turn. The decision step runs in the same request.
3. Small talk goes to the fast route. Otherwise the engine runs, with the planned lookup if there is one.
4. The filler races the reply.
5. Sentences are checked, made speakable, spoken as they arrive.
6. What was heard is saved.

## 3. Turn gate

Microphones hear televisions and other people. In order, cheapest first:

1. Drop sound tags ("[coughs]"), empty text and hums, unless a hum answers the agent's yes/no question. Codes and phone numbers are never noise.
2. Accept goodbyes and stop phrases.
3. Otherwise the small model gives the probability that this was said **to the agent**, from the last exchanges and what the agent was doing. On failure, accept: ignoring a customer is worse than answering noise. One exception: while a summary waits for a yes, a turn the gate could not judge never commits; ask again.

Do not generate a reply before the gate accepts. Loudness compared with this caller's own accepted turns is a useful extra sign; turn off automatic gain in the browser for it. Phone audio needs its own thresholds.

**End of turn:** wait longer when the words sound unfinished or a number is half said. Starting points: 0.5-0.8 s with streaming STT; 1.5-2 s when STT only takes whole clips. Tune on real calls.

## 4. Speech to text

Test it on real recordings in each language before choosing. Streaming is faster but some models guess the language from the first moment and get it wrong; whole-clip is slower and steadier. Fix the language only if the business has one. Turn spoken digits into digits before the engine sees them.

## 5. Speaking

- **Stream.** The engine's `sink` receives each sentence once guarded. Split on every language's full stop (also "।", "。", "؟"), never inside a decimal, an abbreviation or a link; cut run-ons near 200 characters.
- **A sentence fails its check:** hold it, fix the rest with a note of what was already said, and continue. Never repeat or contradict what was spoken.
- **Speaking style** is a short note added to the engine's prompt: one or two sentences, one question, no lists, links, emoji or markdown; offer at most three choices.
- **Speakable text**, changed only on the way to TTS: numbers, money, dates and times as words in the reply's language; codes and phone numbers digit by digit. The transcript keeps the written form.
- Read back names, numbers, dates and codes before using them.
- Links and long lists: offer to send them another way, if the backend can.

## 6. Making it feel quick

Measure **caller stops -> first sound**. In order of effect:

1. Load context once at the start and hold it; refresh in the background. Save lines in the background, the caller's before the agent's.
2. Decide and gate in one request; write lookup arguments at the same moment.
3. **Fast route:** greetings, thanks, "say that again", goodbye: the small model answers from the conversation only. Any number, name or fact not already said hands the turn to the engine, and nothing is spoken first.
4. **Filler:** the small model writes one short line on what is being checked, at most 12 words, with no fact. Spoken only if ready before the first sentence; late or unsafe means silence. Cache its audio. None on the fast route.
5. Stream sentences.
6. Warm connections and models before the greeting.

## 7. Interruption

- **Pause first, judge second.** Clear speech over the agent (about 0.3 s, near the caller's level) pauses the audio at once, within about 0.3 s. Then judge: a stop phrase, or speech meant for the agent, makes it a real interruption; a hum, noise or another person resumes the sentence from where it paused. Waiting for the judgement before going quiet makes the agent talk over the caller for a second or more. If the line cannot pause, stop and say the sentence again.
- Real interruption: clear queued audio, cancel the turn's tasks. A write already started runs to its end, and its result is told next.
- History keeps only what was heard. A yes counts only if the summary had been heard.

## 8. The call

- **Greeting:** fixed words, no model, said at once: who this is, and that it is an AI or recorded if the law or the business asks. Ignore speech until it starts.
- **Silence:** ask once after a while, then say goodbye and end.
- **Ending:** the `end_call` tool ends the call only after the goodbye has played. Also a time limit, nobody joining, hang-up, lost backend. Every path goes through one function that reports the end exactly once.
- **Person:** transfer if the line can; otherwise take a call-back and record it.
- **Long calls:** renew short-lived tokens before they run out.

## 9. When speech fails

Two providers for STT and for TTS if possible, tried in order; short time limits, so one stuck request does not hold the call; make sure an expired key or used-up quota raises an error instead of silence. Both down: a recorded sentence, then transfer or end.

## 10. Log and test

Per turn: end of speech -> transcript -> gate -> first sentence -> first audio, route, filler used or dropped, interruptions and how fast the agent went quiet. Per call: length, STT minutes, TTS characters, cost.

Test with fake audio services and a fake clock: hum while speaking (pauses, then resumes); other people talking; "stop"; time from caller's speech to silence; interruption before, during and after a summary; pause inside a phone number; filler late or unsafe; failed second sentence; provider fails mid-call; silence; hang-up during a booking; each way of ending gives one end event. Then real calls in every language: offline tests cannot show recognition, echo or delay.
