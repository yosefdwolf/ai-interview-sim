/** The four measures from the spec, plus pace and pauses. Plain arithmetic on word timestamps: no AI here. */

export interface Word {
  /** Text as shown, with punctuation. */
  t: string;
  /** Start and end, in seconds from the moment the question finished. */
  s: number;
  e: number;
}
/** Inclusive word indexes. */
export type Range = [number, number];

export const LIMITS = {
  fillersPerMinute: 5,
  shortMs: 30_000,
  longMs: 120_000,
  slowStartMs: 10_000,
  pauseSeconds: 3,
  fastWordsPerMinute: 190,
};

export const norm = (s: string) => s.toLowerCase().replace(/[’]/g, "'").replace(/[^a-z0-9']/g, "");

const ALWAYS = [["um"], ["uh"], ["er"], ["erm"], ["hmm"], ["basically"]];
/** Often real words ("I like it", "what kind of bug"), so the analyzer decides these from context. */
const SOMETIMES = [["like"], ["you", "know"], ["i", "mean"], ["sort", "of"], ["kind", "of"], ["so"], ["right"], ["actually"], ["literally"], ["well"], ["okay"], ["yeah"]];

export interface FillerCandidate {
  range: Range;
  certain: boolean;
}

export function findFillers(words: Word[]): FillerCandidate[] {
  const w = words.map((x) => norm(x.t).replace(/^u+m+$/, "um").replace(/^u+h+$/, "uh"));
  const out: FillerCandidate[] = [];
  for (let i = 0; i < w.length; i++) {
    const match = (p: string[]) => p.every((x, k) => w[i + k] === x);
    const always = ALWAYS.find(match);
    const hit = always ?? SOMETIMES.find(match);
    if (!hit) continue;
    out.push({ range: [i, i + hit.length - 1], certain: !!always });
    i += hit.length - 1;
  }
  return out;
}

/** Where a quote sits in the transcript, ignoring case and punctuation. Null if it was never said. */
export function locate(words: Word[], quote: string): Range | null {
  const q = quote.split(/\s+/).map(norm).filter(Boolean);
  if (!q.length) return null;
  const idx: number[] = [];
  const w: string[] = [];
  words.forEach((x, i) => {
    // A single transcript token such as "full-time" may be quoted as two words.
    for (const part of x.t.split(/[\s-]+/)) if (norm(part)) (w.push(norm(part)), idx.push(i));
  });
  const parts = quote.split(/[\s-]+/).map(norm).filter(Boolean);
  for (let i = 0; i + parts.length <= w.length; i++)
    if (parts.every((x, k) => w[i + k] === x)) return [idx[i], idx[i + parts.length - 1]];
  return null;
}

export const textOf = (words: Word[], [a, b]: Range) => words.slice(a, b + 1).map((w) => w.t).join(" ");

export interface Measures {
  fillerCount: number;
  fillersPerMinute: number;
  fillersFlagged: boolean;
  answerMs: number;
  lengthFlag: "short" | "long" | null;
  timeToStartMs: number;
  startFlagged: boolean;
  wordsPerMinute: number;
  /** Silences inside the answer longer than LIMITS.pauseSeconds, as [start, end] seconds. */
  pauses: [number, number][];
}

/** Recording starts when the question ends, so the first word's timestamp is the time to start. */
export function timing(words: Word[], audioMs: number) {
  const start = Math.round((words[0]?.s ?? 0) * 1000);
  const last = Math.round((words.at(-1)?.e ?? 0) * 1000);
  return { timeToStartMs: start, answerMs: Math.max(audioMs, last) - start };
}

/** A typed answer has no recording, so it is timed as if spoken at an ordinary 150 words a minute. */
export function typedAnswer(text: string) {
  const words: Word[] = text.split(/\s+/).filter(Boolean).map((t, i) => ({ t, s: +(i * 0.4).toFixed(2), e: +(i * 0.4 + 0.35).toFixed(2) }));
  return { transcript: words.map((w) => w.t).join(" "), words, audioMs: words.length * 400 };
}

export function measure(words: Word[], audioMs: number, fillers: Range[]): Measures {
  const { timeToStartMs, answerMs } = timing(words, audioMs);
  const minutes = Math.max(answerMs, 1000) / 60_000;
  const perMinute = fillers.length / minutes;
  const pauses: [number, number][] = [];
  for (let i = 1; i < words.length; i++)
    if (words[i].s - words[i - 1].e >= LIMITS.pauseSeconds) pauses.push([words[i - 1].e, words[i].s]);
  // Pace is how fast they talk, so long silences don't count toward it.
  const silent = pauses.reduce((sum, [from, to]) => sum + to - from, 0);
  const spokenMinutes = Math.max(((words.at(-1)?.e ?? 0) - (words[0]?.s ?? 0) - silent) / 60, 1 / 60);
  return {
    fillerCount: fillers.length,
    fillersPerMinute: Math.round(perMinute * 10) / 10,
    // One "um" in a ten-second answer is 6 a minute. A single filler is never worth a flag.
    fillersFlagged: fillers.length > 1 && perMinute > LIMITS.fillersPerMinute,
    answerMs,
    lengthFlag: answerMs < LIMITS.shortMs ? "short" : answerMs > LIMITS.longMs ? "long" : null,
    timeToStartMs,
    startFlagged: timeToStartMs > LIMITS.slowStartMs,
    wordsPerMinute: Math.round(words.length / spokenMinutes),
    pauses,
  };
}
