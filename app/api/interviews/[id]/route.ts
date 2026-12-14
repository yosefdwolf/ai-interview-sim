import { api } from "@/lib/http";
import { interviewState, removeFromHistory } from "@/lib/interviews";

export const GET = api((_req, user, { id }) => interviewState(user, id));
export const DELETE = api(async (req, user, { id }) => {
  const body = await req.json().catch(() => null);
  return removeFromHistory(user, id, body?.eraseAudio === true);
});
