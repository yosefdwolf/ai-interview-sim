# AI Interview Simulator

**[interview.graydates.com](https://interview.graydates.com)** · [sample report, no sign-in](https://interview.graydates.com/example) · [user guide](https://interview.graydates.com/guide)

Most people never hear their own interview answers. This site interviews you out loud, then hands each answer back marked up: every "um", every long silence, where you rambled, and what was missing.

Made for MCON 368. The class spec has problems, and [SPEC-ISSUES.md](SPEC-ISSUES.md) lists 41 of them with what we did about each.

## Try it on your computer

You don't need any keys. The demo uses a scripted AI that ignores what you say.

```bash
npm install
npm run demo
```

Then open `http://localhost:3000/auth/dev?email=team@demo.local`, which signs you in as a team member.

To run the real thing, with your own keys or your own copy online, follow [SETUP.md](SETUP.md).

## What happens to one answer

1. **You talk.** The browser records, and streams a copy to Deepgram for the live captions.
2. **You click Done answering.** Two things start at once: the recording is saved and transcribed again, carefully, while OpenAI writes the follow-up from the captions. The interviewer's voice also starts playing while the rest of it is still being made. Both are why the next question comes quickly.
3. **The interview ends.** OpenAI reviews each question with its follow-ups, all at the same time. A last call reads those reviews and picks the three fixes.
4. **The server checks the work.** The quote beside each answer must match your transcript word for word. If it doesn't, the server picks a real line instead.

## What the AI is not trusted with

- **Counting and timing.** [lib/measures.ts](lib/measures.ts) works these out from the time of each word. The AI only judges whether a "so", "like" or "you know" was filler.
- **Who can see what.** [lib/interviews.ts](lib/interviews.ts) checks that an interview is yours, or that you're staff, before anything is read or changed. Someone else's interview looks the same as one that doesn't exist.
- **Failing quietly.** [lib/ai/call.ts](lib/ai/call.ts) wraps every AI call: it logs the cost and time, retries once, then says so. If that happens mid-interview, your answer is kept and you can send it again.

## What we changed from the spec, and why

[SPEC-ISSUES.md](SPEC-ISSUES.md) explains every problem we found. These are the places where the site does something different from what the spec says.

| The spec says | The site does | Why |
|---|---|---|
| Follow-ups after *each* answer | One or two per main question, then it moves on | A reply to a follow-up is also an answer, so the interview would never end |
| A turn ends *only* on Done answering | Also at 3 minutes, and with End interview | The spec asks for those two as well, so "only" can't be true |
| Over 5 fillers a minute is flagged | It also takes at least two fillers | One "um" in a ten-second answer is six a minute |
| Count um, uh, like, you know and so on | We added so, right, well, okay, yeah, actually, literally, er, erm and hmm. AI ignores the ones that carry meaning | People say "so" as filler more than "basically" |
| Under 30 seconds is flagged | Not for a follow-up, unless the answer needs work | A good reply to "how many people?" is short |
| If an AI call fails twice, the interview fails | Your answer is kept and you can send it again. It fails if that doesn't work either | A few bad seconds shouldn't cost someone their interview |
| A lost connection ends the interview | You have 30 minutes to pick it up again | Closing a laptop isn't giving up |
| Delete hides an interview, and the team keeps everything | You can also erase the recordings for good | People expect Delete to delete |
| Reports have no score | Each report has a grade from 1 to 5, and the Guide says what the numbers mean | Without one, it's hard to tell whether you're ready or getting better |

The class's AI reviewer signs in at `/grader` with a key. That account is an ordinary user with three differences: no daily limit, no microphone, and a box to type answers in. Typed answers have no recording, so the report estimates their length and says so. Everyone else still has to speak.

## What we added to the spec

- A clickable timeline of each answer, and a transcript where any word plays from that moment
- Pauses, speaking pace, and a check for situation, task, action and result
- Phones, not only laptops
- Thirty minutes to pick up an interview after the page closes or the connection drops
- A way to erase your recordings for good
- Progress: each report checks whether you fixed what the last one told you to, and History compares your first report with your latest
- Reports you can print

## Finding your way around the code

```
app/          pages, and the API under app/api
components/   InterviewRoom.tsx runs the live interview, Report.tsx draws the report
lib/          database, sign-in, measurements
lib/ai/       prompts and every call to OpenAI and Deepgram
scripts/      the setup command, and rerunning reports on old interviews
tests/        unit tests, and full interviews in a real browser
```

It's a Next.js app with a Postgres database and a private disk for recordings, all on Railway. Answers are transcribed with Deepgram's Nova-2 instead of the newer Nova-3, because it hears more "ums": on 45 clips of real conversation it caught 66 of 70, and Nova-3 caught 55.

## Checking a change

```bash
npm test
```

```bash
npm run test:e2e
```

The second one needs macOS, Chrome and Postgres. It takes about four minutes. It holds whole interviews with a fake microphone and stand-in AI services, and covers the spec's acceptance checks. It can't tell you whether the real AI is any good, so finish with an interview of your own.

Filler words get their own test, with a real voice and the real AI. Read eight lines aloud once, and the recordings stay on your computer:

```bash
npm run test:voice:record
```

Then, after any change to transcription or the report:

```bash
npm run test:voice
```

To try a new report prompt on old interviews, export them from Team view, edit [lib/ai/analyzer.ts](lib/ai/analyzer.ts), raise `REPORT_VERSION`, and run:

```bash
OPENAI_API_KEY=... npm run reanalyze -- export.json --limit 5
```
