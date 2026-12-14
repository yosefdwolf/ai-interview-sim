import { callAI } from "@/lib/ai/call";
import { speak, VOICE_MODEL } from "@/lib/ai/deepgram";
import { api } from "@/lib/http";
import { promptToSpeak } from "@/lib/interviews";

export const GET = api(async (req, user, { id }) => {
  const { text, interviewId } = await promptToSpeak(user, id, new URL(req.url).searchParams.get("line") === "goodbye");
  const voice = await callAI(
    { interviewId, turnId: id, step: "speech", promptVersion: "speech-2", model: VOICE_MODEL, input: { text } },
    (signal) => speak(text, signal),
    { timeoutMs: 4000, describe: () => "started" },
  );
  // Raw 16-bit samples, 24,000 a second. No buffering on the way, or streaming would be pointless.
  return new Response(voice, { headers: { "content-type": "audio/pcm", "cache-control": "no-store", "x-accel-buffering": "no" } });
});
