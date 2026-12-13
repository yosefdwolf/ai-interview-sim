import { api, jsonBody, Problem } from "@/lib/http";
import { startInterview } from "@/lib/interviews";

export const maxDuration = 60;

export const POST = api(async (req, user) => {
  const b = await jsonBody(req);
  const role = typeof b.role === "string" ? b.role.replace(/[\s<>]+/g, " ").trim() : "";
  if (role.length > 80) throw new Problem(400, "role", "Keep the target role under 80 characters.");
  if (b.length !== 3 && b.length !== 5) throw new Problem(400, "length", "Choose Short or Standard.");
  return startInterview(user, role || null, b.length);
});
