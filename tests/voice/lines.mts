import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

try {
  process.loadEnvFile(".env.local");
} catch {}
delete process.env.DATABASE_URL; // the call log of these tests goes to a throwaway database
process.env.PGLITE_DIR = mkdtempSync(path.join(tmpdir(), "voice-test-"));

export const FOLDER = process.env.VOICE_RECORDINGS || path.resolve("tests/voice/recordings");

/** What to say, and the filler words that must be tagged in it. Anything else tagged is a mistake. */
export const LINES: [text: string, fillers: Record<string, number>][] = [
  ["Um, I worked at a camp last summer.", { um: 1 }],
  ["So, uh, there were like twelve kids.", { so: 1, uh: 1, like: 1 }],
  ["I was, like, so tired, and, um, nobody else was around.", { like: 1, um: 1 }],
  ["And one of them, you know, just didn't want to walk.", { "you know": 1 }],
  ["I mean, it was kind of a mess.", { "i mean": 1, "kind of": 1 }],
  ["So basically I, uh, sat down with him and, um, asked what was wrong.", { so: 1, basically: 1, uh: 1, um: 1 }],
  ["And we finished the trail together, so, yeah.", { so: 1, yeah: 1 }],
  ["I like hiking, so I went again, and it went well.", {}],
];

/** Runs one recording through the same two steps the site uses: transcribe, then decide what was filler. */
export async function listen(audio: Buffer, mime: string) {
  const { transcribe } = await import("../../lib/ai/deepgram");
  const { analyze } = await import("../../lib/ai/analyzer");
  const { norm, textOf } = await import("../../lib/measures");
  const { value: heard } = await transcribe(audio, mime, false, AbortSignal.timeout(30_000));
  const caught: Record<string, number> = {};
  const marked: number[] = [];
  if (heard.words.length) {
    const turn = { id: "1", position: 0, questionIndex: 0, kind: "question" as const, prompt: "Tell me about a time you helped someone.", transcript: heard.transcript, words: heard.words, audioMs: heard.audioMs };
    const report = await analyze(undefined, null, [turn]);
    for (const f of report.answers[0].fillers) {
      const word = textOf(heard.words, f).split(" ").map(norm).join(" ").replace(/^u+m+$/, "um").replace(/^u+h+$/, "uh");
      caught[word] = (caught[word] ?? 0) + 1;
      for (let i = f[0]; i <= f[1]; i++) marked.push(i);
    }
  }
  return { words: heard.words.map((w) => w.t), caught, marked };
}
