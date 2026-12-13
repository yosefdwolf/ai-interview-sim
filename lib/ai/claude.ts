import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";
import type { CallResult } from "./call";

export const INTERVIEW_MODEL = process.env.INTERVIEW_MODEL || "claude-opus-5-5";
export const REPORT_MODEL = process.env.REPORT_MODEL || "claude-opus-5-5";

/** US dollars per million tokens: input, output. Used for the Team view cost estimate. */
const PRICES: Record<string, [number, number]> = {
  "claude-opus-5-5": [4, 20],
  "claude-sonnet-5-5": [2, 10],
  "claude-haiku-5-5": [0.1, 0.5],
  "claude-opus-4-8": [5, 25],
  "claude-sonnet-5": [2, 10],
};

let client: Anthropic | undefined;
function anthropic() {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is not set");
  // callAI owns retries, so each attempt is logged.
  return (client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 0 }));
}

/** One structured request. Throws unless the reply matches the schema. */
export async function askClaude<S extends z.ZodType>(p: {
  model: string;
  system: string;
  prompt: string;
  schema: S;
  effort: "low" | "medium";
  maxTokens: number;
  signal: AbortSignal;
}): Promise<CallResult<z.infer<S>>> {
  const haiku = p.model.startsWith("claude-haiku");
  const res = await anthropic().beta.messages.parse(
    {
      model: p.model,
      max_tokens: p.maxTokens,
      system: p.system,
      messages: [{ role: "user", content: p.prompt }],
      output_config: { effort: p.effort, format: zodOutputFormat(p.schema) as any },
      // If a safety classifier wrongly declines an ordinary answer, another model finishes the request.
      ...(haiku ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }),
    } as any,
    { signal: p.signal },
  );
  if (res.stop_reason === "refusal") throw new Error("The model declined this request");
  if (res.stop_reason === "max_tokens") throw new Error("The reply was cut off");
  const value = p.schema.parse((res as any).parsed_output);
  const [inPrice, outPrice] = PRICES[res.model] ?? PRICES[p.model] ?? [0, 0];
  const u = res.usage;
  const input = u.input_tokens + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0);
  return { value, model: res.model, costUsd: (input * inPrice + u.output_tokens * outPrice) / 1e6 };
}
