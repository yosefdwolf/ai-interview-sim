import { captionAccess } from "@/lib/ai/deepgram";
import { api, Problem } from "@/lib/http";
import { interviewState } from "@/lib/interviews";

export const POST = api(async (_req, user, { id }) => {
  if ((await interviewState(user, id)).status !== "in_progress") throw new Problem(409, "ended", "This interview has ended.");
  return captionAccess().catch((e) => {
    console.error("captions:", e.message);
    throw new Problem(503, "captions", "Live captions are unavailable.");
  });
});
