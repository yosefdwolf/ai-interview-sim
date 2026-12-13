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
