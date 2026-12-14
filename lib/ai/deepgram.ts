import type { Word } from "../measures";
import type { CallResult } from "./call";

/**
 * Not the newest model, on purpose. On the same recordings nova-3 often drops every "um", even with
 * filler_words on (0 of 5 in one test), while nova-2 kept 5 of 5. The filler count depends on it.
 */
export const LISTEN_MODEL = "nova-2";
/** Live captions only help the speaker and start the follow-up early, so accuracy with words wins there. */
const LIVE_MODEL = "nova-3";
export const VOICE_MODEL = process.env.VOICE_MODEL || "aura-2-hyperion-en";
const PRICE = { filePerMinute: 0.0043, livePerMinute: 0.0048, speechPerChar: 0.03 / 1000 };

const base = () => (process.env.DEEPGRAM_BASE_URL || "https://api.deepgram.com").replace(/\/$/, "");
function auth() {
  if (!process.env.DEEPGRAM_API_KEY) throw new Error("DEEPGRAM_API_KEY is not set");
  return { authorization: `Token ${process.env.DEEPGRAM_API_KEY}` };
}
async function check(res: Response) {
  if (!res.ok) throw new Error(`Deepgram returned ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res;
}

// filler_words keeps every "um" and "uh"; mip_opt_out keeps recordings out of model training (spec P4).
const LISTEN = { model: LISTEN_MODEL, language: "en", punctuate: "true", filler_words: "true", mip_opt_out: "true" };

export interface Transcription {
  transcript: string;
  words: Word[];
  audioMs: number;
}

export async function transcribe(audio: Buffer, mime: string, live: boolean, signal: AbortSignal): Promise<CallResult<Transcription>> {
  const res = await check(
    await fetch(`${base()}/v1/listen?${new URLSearchParams(LISTEN)}`, {
      method: "POST",
      headers: { ...auth(), "content-type": mime },
      body: new Uint8Array(audio),
      signal,
    }),
  );
  const body = await res.json();
  const alt = body?.results?.channels?.[0]?.alternatives?.[0];
  if (!alt || !Array.isArray(alt.words)) throw new Error("Deepgram sent a reply without a transcript");
  const words: Word[] = alt.words.map((w: any) => ({
    t: String(w.punctuated_word ?? w.word),
    s: Number(w.start),
    e: Number(w.end),
  }));
  const seconds = Number(body.metadata?.duration ?? 0);
  return {
    value: { transcript: words.map((w) => w.t).join(" "), words, audioMs: Math.round(seconds * 1000) },
    costUsd: (seconds / 60) * (PRICE.filePerMinute + (live ? PRICE.livePerMinute : 0)),
  };
}

/** Returns as soon as the voice starts, so the browser can play it while the rest is still being made. */
export async function speak(text: string, signal: AbortSignal): Promise<CallResult<ReadableStream<Uint8Array>>> {
  const ctl = new AbortController();
  const giveUp = () => ctl.abort(signal.reason);
  signal.addEventListener("abort", giveUp);
  const params = new URLSearchParams({ model: VOICE_MODEL, encoding: "linear16", sample_rate: "24000", container: "none", mip_opt_out: "true" });
  const res = await check(
    await fetch(`${base()}/v1/speak?${params}`, {
      method: "POST",
      headers: { ...auth(), "content-type": "application/json" },
      body: JSON.stringify({ text }),
      signal: ctl.signal,
    }),
  );
  signal.removeEventListener("abort", giveUp); // the time limit is for starting, not for finishing
  if (!res.body) throw new Error("Deepgram sent no audio");
  return { value: res.body, costUsd: text.length * PRICE.speechPerChar };
}

/**
 * Live captions run from the browser straight to Deepgram. It gets a token that can only open a
 * transcription socket and dies in 30 seconds; the API key stays here.
 */
export async function captionAccess() {
  const res = await check(
    await fetch(`${base()}/v1/auth/grant`, {
      method: "POST",
      headers: { ...auth(), "content-type": "application/json" },
      body: JSON.stringify({ ttl_seconds: 30 }),
      signal: AbortSignal.timeout(6000),
    }),
  );
  const { access_token } = await res.json();
  const params = new URLSearchParams({ ...LISTEN, model: LIVE_MODEL, interim_results: "true", encoding: "linear16", sample_rate: "16000", channels: "1" });
  return { token: access_token as string, url: `${base().replace(/^http/, "ws")}/v1/listen?${params}` };
}
