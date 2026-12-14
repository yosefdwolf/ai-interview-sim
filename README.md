# AI Interview Simulator

Practice a behavioral interview out loud. An AI interviewer asks questions, waits while you think, and follows up on what you said. Then you get a report: the top 3 things to fix, a note and a quote for every answer, and your filler words, length, rambling, pauses and time to start.

Built for MCON 368 from the shared v1 spec.

- [SETUP.md](SETUP.md): accounts, keys and deployment
- [SPEC-ISSUES.md](SPEC-ISSUES.md): what is wrong with the spec, and what we did about it
- The site's own `/guide` page explains it to users, and `/example` shows a sample report

## Look around with no keys

```bash
npm install
npm run demo
```

Open `http://localhost:3000/auth/dev?email=team@demo.local`. In the demo the AI is scripted and ignores what you say.

## Beyond the spec

- A timeline of every answer, drawn to scale: words, silences and fillers. Click it, or any word of the transcript, to hear that moment.
- Pauses, pace, and a check for situation, task, action and result.
- Works on phones, and in any browser that can record audio.
- Dropped interviews can be continued for 30 minutes. A failed upload keeps the recording and lets you send it again.
- Speaker test, repeat question, printable report, sample report, and progress across interviews.

## How it works

| Part | Choice | Why |
|---|---|---|
| Site and API | Next.js on Railway | One project runs the site, database and disk |
| Database, recordings | Railway Postgres and a private disk | Nothing has a public address |
| Sign-in | Google, handled on our server | Roles come from a list of emails, checked on every request |
| Speech | Deepgram Nova-2 and Aura-2 | Keeps every "um" (the newer Nova-3 often drops them), and times every word |
| Questions, follow-ups, report | OpenAI (GPT-6.2 Sol) | Set the model with an environment variable |

**One turn.** The browser records the answer and streams a copy for live captions. On Done answering, the server saves the recording and transcribes it, and starts on the follow-up from the captions at the same time. The saved transcript always comes from the recording.

**The report.** Each question and its follow-ups are reviewed in parallel, then one more call picks the three fixes. Counts and times are calculated from word timestamps in [lib/measures.ts](lib/measures.ts), not by the AI. The AI only decides whether words like "like" are fillers. Every quote is checked against the transcript.

**Failures.** Every AI call goes through [lib/ai/call.ts](lib/ai/call.ts), which logs it, retries once, then gives up. Only the server can mark an interview failed.

**Access.** Every read goes through one ownership check in [lib/interviews.ts](lib/interviews.ts). Someone else's interview looks the same as one that doesn't exist.

## Try a new report prompt on old interviews

Export from Team view, edit [lib/ai/analyzer.ts](lib/ai/analyzer.ts), raise `REPORT_VERSION`, then:

```bash
OPENAI_API_KEY=... npm run reanalyze -- export-interviews-2026-12-16.json --limit 5
```

## Tests

```bash
npm test
```

```bash
npm run test:e2e
```

The second drives the production build in Chrome with a fake microphone and stand-ins for the AI services, and covers the spec's acceptance checks. It needs macOS, Chrome and Postgres. It can't judge the real AI's speed, voice or writing; the last step of SETUP.md covers that.
