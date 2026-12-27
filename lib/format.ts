import type { Status } from "./interviews";

export const clock = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor((ms % 60_000) / 1000)).padStart(2, "0")}`;
export const lengthName = (n: number) => (n === 3 ? "Short" : "Standard");
export const STATUS: Record<Status, string> = {
  in_progress: "In progress",
  completed: "Completed",
  ended_early: "Ended early",
  failed: "Failed",
};
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** How a finished interview closes, spoken and shown. */
/** Longest typed answer, in characters: about what three minutes of fast speech comes to. */
export const MAX_TYPED = 6000;
export const GOODBYE = "That's everything I wanted to ask. Thanks for talking with me today.";
