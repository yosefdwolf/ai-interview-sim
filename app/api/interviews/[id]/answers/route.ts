import { api, isUuid, Problem } from "@/lib/http";
import { submitAnswer } from "@/lib/interviews";
import { MAX_TYPED } from "@/lib/format";

const MAX_BYTES = 10_000_000; // several times what six minutes of speech needs

export const POST = api(async (req, user, { id }) => {
  const form = await req.formData().catch(() => null);
  const typed = form?.get("typed");
  const audio = typeof typed === "string" ? new Blob() : form?.get("audio");
  const turnId = form?.get("turnId");
  if (!form || !(audio instanceof Blob) || !isUuid(turnId)) throw new Problem(400, "bad_request", "That answer didn't arrive in one piece. Please send it again.");
  const flags = { ending: form.get("ending") === "1", again: form.get("again") === "1" };
  if (typeof typed === "string") {
    if (!user.isGrader) throw new Problem(403, "speak", "Answers are spoken, not typed.");
    if (typed.length > MAX_TYPED) throw new Problem(413, "too_long", "That answer is too long. Please shorten it.");
    // Postgres text cannot hold NUL characters.
    return submitAnswer(user, id, { turnId, audio: Buffer.alloc(0), mime: "", typed: typed.replaceAll("\0", ""), liveTranscript: "", ...flags });
  }
  const mime = audio.type.split(";")[0];
  if (!/^(audio|video)\/(webm|mp4|ogg|wav|x-wav)$/.test(mime)) throw new Problem(415, "format", "Your browser sent a recording format we can't read. Try current Chrome, Edge or Safari.");
  if (audio.size > MAX_BYTES) throw new Problem(413, "too_long", "That recording is too large to send. Please give a shorter answer.");
  if (audio.size < 200) throw new Problem(422, "empty_answer", "We didn't catch any words in that answer. Please say it again.");
  return submitAnswer(user, id, {
    turnId,
    audio: Buffer.from(await audio.arrayBuffer()),
    mime,
    liveTranscript: String(form.get("liveTranscript") ?? "").slice(0, 8000),
    ...flags,
  });
});
