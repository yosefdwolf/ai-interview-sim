import { api, jsonBody, Problem } from "@/lib/http";
import { rate } from "@/lib/interviews";

export const POST = api(async (req, user, { id }) => {
  const b = await jsonBody(req);
  if (!Number.isInteger(b.score) || (b.score as number) < 1 || (b.score as number) > 5) throw new Problem(400, "score", "Choose a score from 1 to 5.");
  const comment = typeof b.comment === "string" ? b.comment.trim().slice(0, 1000) : "";
  await rate(user, id, b.score as number, comment || null);
});
