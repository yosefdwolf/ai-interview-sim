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
export interface ReportContent {
  summary: string;
  strength: string;
  fixes: Fix[];
  answers: AnswerReport[];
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
