import type { Measures, Range, Word } from "./measures";

export interface AnswerReport {
  turnId: string;
  /** "Answer 1" is the first thing the user said, follow-ups included. */
  number: number;
  verdict: "strong" | "solid" | "needs work";
  note: string;
  quote: string;
  quoteRange: Range;
  star: { situation: boolean; task: boolean; action: boolean; result: boolean } | null;
  rambling: { flagged: boolean; why: string; quote: string; range: Range | null };
  fillers: Range[];
  measures: Measures;
}
export interface Fix {
  title: string;
  why: string;
  tryThis: string;
  answer: number;
}
/** Main answers with a situation, task, action and result, out of all main answers. */
export interface Stories {
  complete: number;
  of: number;
}
export const storiesIn = (answers: AnswerReport[]): Stories => {
  const main = answers.flatMap((a) => (a.star ? [a.star] : []));
  return { complete: main.filter((s) => s.situation && s.task && s.action && s.result).length, of: main.length };
};
/** What the report before this one said to work on. */
export interface LastTime {
  title: string;
  why: string;
  stories: Stories;
}
export interface ReportContent {
  /** 1 to 5. Missing on reports made before it was added. */
  grade?: number;
  summary: string;
  strength: string;
  fixes: Fix[];
  answers: AnswerReport[];
  /** Missing on a first report, and on reports made before this was added. */
  last?: LastTime & { result: "yes" | "partly" | "not yet" | "no chance"; note: string };
}
export interface AnsweredTurn {
  id: string;
  position: number;
  questionIndex: number;
  kind: "question" | "followup";
  prompt: string;
  transcript: string;
  words: Word[];
  audioMs: number;
}
