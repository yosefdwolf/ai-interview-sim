import { randomUUID } from "node:crypto";
import { query } from "../db";

export interface CallInfo {
  interviewId?: string;
  turnId?: string;
  step: "question" | "followup" | "transcription" | "speech" | "report";
  promptVersion: string;
  model: string;
  input: unknown;
}
export interface CallResult<T> {
  value: T;
  costUsd: number;
  /** The exact model version that answered. */
  model?: string;
}

/** Postgres jsonb rejects NUL characters. */
const json = (v: unknown) => JSON.stringify(v ?? null).replace(/\\u0000/g, "");

async function log(i: CallInfo, started: number, r: { output?: unknown; cost?: number; model?: string; error?: string }) {
  await query(
    `insert into ai_calls (id, interview_id, turn_id, step, prompt_version, model, input, output, latency_ms, cost_usd, error)
     values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9,$10,$11)`,
    [
      randomUUID(), i.interviewId ?? null, i.turnId ?? null, i.step, i.promptVersion, r.model ?? i.model,
      json(i.input), r.output === undefined ? null : json(r.output), Date.now() - started, r.cost ?? 0, r.error ?? null,
    ],
  ).catch((e) => console.error("could not save AI call log:", e.message));
}

/** Runs one AI step: logs every attempt, and retries exactly once (spec: failure cases). */
export async function callAI<T>(
  info: CallInfo,
  run: (signal: AbortSignal) => Promise<CallResult<T>>,
  opts: { timeoutMs: number; describe?: (v: T) => unknown },
): Promise<T> {
  let last: unknown;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const started = Date.now();
    try {
      const r = await run(AbortSignal.timeout(opts.timeoutMs));
      await log(info, started, { output: opts.describe ? opts.describe(r.value) : r.value, cost: r.costUsd, model: r.model });
      return r.value;
    } catch (e) {
      last = e;
      const message = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
      await log(info, started, { error: message.slice(0, 1000) });
      // A network blip fails in milliseconds. Trying again that soon would meet the same blip.
      if (attempt === 1) await new Promise((r) => setTimeout(r, Math.max(0, 1200 - (Date.now() - started))));
    }
  }
  throw last;
}
