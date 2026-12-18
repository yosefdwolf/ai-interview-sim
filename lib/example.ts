import { locate, measure, type Range, type Word } from "./measures";
import type { AnsweredTurn, AnswerReport, ReportContent } from "./report-types";

/** Sample data for the public example. Markup: *filler words*, {4} = four seconds of silence. */
function speak(script: string, startAfter: number) {
  const words: Word[] = [];
  const fillers: Range[] = [];
  let at = startAfter;
  let open = -1;
  for (const token of script.split(/\s+/)) {
    const gap = /^\{([\d.]+)\}$/.exec(token);
    if (gap) {
      at += Number(gap[1]);
      continue;
    }
    if (/^\*/.test(token)) open = words.length;
    const t = token.replace(/\*/g, "");
    const length = 0.13 + t.length * 0.045;
    words.push({ t, s: at, e: at + length });
    if (/\*[.,]?$/.test(token) && open >= 0) {
      fillers.push([open, words.length - 1]);
      open = -1;
    }
    at += length + (/[.?]$/.test(t) ? 0.5 : /,$/.test(t) ? 0.22 : 0.05);
  }
  return { words, fillers, audioMs: Math.round((at + 0.6) * 1000) };
}

type Sample = Pick<AnswerReport, "verdict" | "note" | "quote" | "star"> & { kind: AnsweredTurn["kind"]; q: number; prompt: string; script: string; start: number; rambling?: [string, string] };

const SAMPLES: Sample[] = [
  {
    kind: "question", q: 0, start: 3.1, verdict: "needs work",
    prompt: "Tell me about a time you disagreed with a teammate. What did you do?",
    script: "*Um,* *so* last spring, in my databases class, I had a project partner named Priya, and she wanted to *like* rewrite our whole backend two weeks before the deadline. {4} And I thought we should *uh* keep what we had, because it already passed most of the tests. *So* *um* we talked about it, and *you know* we went back and forth for a while. I made a list of what would break if we switched. {3.5} And *um* in the end it *kind of* worked out for everyone. *Basically* we got it in on time and it was fine.",
    note: "You set up the disagreement clearly, and the list of what would break is a good specific action. The ending lets it down: we never learn what you decided or how it turned out.",
    quote: "in the end it kind of worked out for everyone",
    star: { situation: true, task: true, action: true, result: false },
  },
  {
    kind: "followup", q: 0, start: 1.8, verdict: "strong",
    prompt: "You said you made a list of what would break. What did Priya say when you showed it to her?",
    script: "She saw that the login and the reports page both depended on the old tables, and she hadn't realized that. So we agreed to keep the old backend and rewrite only the search, which was the part she was really unhappy with. She did that in three days, and I wrote the tests for it. We submitted a day early and got a 94.",
    note: "This is the result your first answer was missing. You name the compromise, say who did what, and finish with a number.",
    quote: "We submitted a day early and got a 94",
    star: null,
  },
  {
    kind: "question", q: 1, start: 11.4, verdict: "solid",
    prompt: "Describe a mistake you made, and what you changed afterward.",
    script: "At my summer job at the bike shop I was in charge of ordering parts. I once ordered forty brake cables instead of fourteen, because I read the number over the phone and never checked it. The boxes took up half the back room. My manager had to call the supplier, and the supplier took most of them back. After that I started reading every order back to the supplier before hanging up. {3.2} So I read it back every time now. Reading it back is the main thing. I always read the order back, whatever it is, and it has not happened again.",
    note: "A real mistake, owned plainly, with a clear change afterward. Your last few sentences make the same point three times, which softens a good ending.",
    quote: "I read the number over the phone and never checked it",
    star: { situation: true, task: true, action: true, result: true },
    rambling: ["You had already finished, then repeated that you read orders back.", "So I read it back every time now. Reading it back is the main thing."],
  },
];

const built = SAMPLES.map((s, i) => {
  const spoken = speak(s.script, s.start);
  const turn: AnsweredTurn = {
    id: `sample-${i}`, position: i, questionIndex: s.q, kind: s.kind, prompt: s.prompt,
    transcript: spoken.words.map((w) => w.t).join(" "), words: spoken.words, audioMs: spoken.audioMs,
  };
  const review: AnswerReport = {
    turnId: turn.id, number: i + 1, verdict: s.verdict, note: s.note, quote: s.quote,
    quoteRange: locate(spoken.words, s.quote)!, star: s.star, fillers: spoken.fillers,
    rambling: { flagged: !!s.rambling, why: s.rambling?.[0] ?? "", quote: s.rambling?.[1] ?? "", range: s.rambling ? locate(spoken.words, s.rambling[1]) : null },
    measures: measure(spoken.words, spoken.audioMs, spoken.fillers),
  };
  return { turn, review };
});

export const exampleTurns = built.map((b) => b.turn);
export const exampleReport: ReportContent = {
  grade: 3,
  summary: "You choose real, specific stories and own your part in them. Your endings are where points are lost: one fades out and one repeats itself.",
  strength: "In answer 2 you gave the compromise, the split of work and the grade in four sentences.",
  fixes: [
    { title: "Finish with the result, not a shrug", why: "Answer 1 ended with “it was fine.” The real result, a day early and a 94, only came out because the interviewer asked.", tryThis: "End the first answer with the outcome: “We kept the backend, rewrote only the search, and got a 94.”", answer: 1 },
    { title: "Swap filler words for a short silence", why: `Answer 1 had ${built[0].review.measures.fillerCount} fillers, mostly where you moved from one point to the next.`, tryThis: "When you feel an “um” coming, close your mouth and take one breath. A one-second silence sounds confident.", answer: 1 },
    { title: "Stop once you have made the point", why: "In answer 3 the story was complete at “before hanging up,” and then you said it three more times.", tryThis: "Decide on your last sentence before you start. Say it once, then click Done answering.", answer: 3 },
  ],
  answers: built.map((b) => b.review),
  last: { title: "Say what you did, not what the team did", why: "", stories: { complete: 0, of: 3 }, result: "yes", note: "In answer 1 you made the list yourself, and in answer 3 the mistake and the new habit are both yours." },
};
