import { callAI } from "@/lib/ai/call";
import { speak, VOICE_MODEL } from "@/lib/ai/deepgram";
import { api } from "@/lib/http";
import { promptToSpeak } from "@/lib/interviews";

export const GET = api(async (_req, user, { id }) => {
  const { text, interviewId } = await promptToSpeak(user, id);
  const mp3 = await callAI(
    { interviewId, turnId: id, step: "speech", promptVersion: "speech-1", model: VOICE_MODEL, input: { text } },
    (signal) => speak(text, signal),
    { timeoutMs: 5000, describe: (b) => ({ bytes: b.length }) },
  );
  return new Response(new Uint8Array(mp3), { headers: { "content-type": "audio/mpeg", "cache-control": "private, max-age=3600" } });
});
