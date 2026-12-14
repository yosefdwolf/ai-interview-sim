import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import type { z } from "zod";
import type { CallResult } from "./call";

export const INTERVIEW_MODEL = process.env.INTERVIEW_MODEL || "gpt-6.2-sol";
export const REPORT_MODEL = process.env.REPORT_MODEL || "gpt-6.2-sol";

/** US dollars per million tokens: input, cached input, output. Used for the Team view cost estimate. */
const PRICES: Record<string, [number, number, number]> = {
  "gpt-6.3-astra": [8, 0.4, 40],
  "gpt-6.2-sol": [2, 0.1, 10],
  "gpt-6.1-terra": [1, 0.05, 5],
  "gpt-6-luna": [0.1, 0.01, 0.5],
};

let client: OpenAI | undefined;
function openai() {
  if (!process.env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY is not set");
  // callAI owns retries, so each attempt is logged.
  return (client ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY, maxRetries: 0 }));
}

/** One structured request. Throws unless the reply matches the schema. */
export async function askModel<S extends z.ZodType>(p: {
  model: string;
  system: string;
  prompt: string;
  schema: S;
  effort: "low" | "medium";
  /** Covers the model's private reasoning as well as the reply. */
  maxTokens: number;
  signal: AbortSignal;
}): Promise<CallResult<z.infer<S>>> {
  const res = await openai().responses.create(
    {
      model: p.model,
      instructions: p.system,
      input: p.prompt,
      reasoning: { effort: p.effort },
      max_output_tokens: p.maxTokens,
      text: { format: zodTextFormat(p.schema, "reply") },
      store: false, // these are people's interview answers, so don't keep them for later retrieval
    },
    { signal: p.signal },
  );
  if (res.status !== "completed") throw new Error(`The reply was cut off: ${res.incomplete_details?.reason ?? res.error?.message ?? res.status}`);
  if (res.output.some((o) => o.type === "message" && o.content.some((c) => c.type === "refusal"))) throw new Error("The model declined this request");
  const value = p.schema.parse(JSON.parse(res.output_text)) as z.infer<S>;
  const [input, cached, output] = PRICES[p.model] ?? [0, 0, 0];
  const u = res.usage;
  const hits = u?.input_tokens_details?.cached_tokens ?? 0;
  return { value, model: res.model, costUsd: (((u?.input_tokens ?? 0) - hits) * input + hits * cached + (u?.output_tokens ?? 0) * output) / 1e6 };
}
