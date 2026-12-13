import { query } from "@/lib/db";
import { api } from "@/lib/http";

export const POST = api(async (_req, user) => {
  await query("update users set notice_accepted_at = coalesce(notice_accepted_at, now()) where id = $1", [user.id]);
});
