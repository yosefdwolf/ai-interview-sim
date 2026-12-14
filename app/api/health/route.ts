import { query } from "@/lib/db";
import { REQUIRED } from "@/lib/env";
import { putAudio } from "@/lib/storage";

export const dynamic = "force-dynamic";
let diskWorks = false;

/** Says only yes or no to the public. What is wrong goes to the logs, all of it at once. */
export async function GET() {
  const problems: string[] = [];
  const missing = REQUIRED.filter((k) => !process.env[k]);
  if (missing.length) problems.push(`missing settings: ${missing.join(", ")}`);
  await query("select 1").catch((e) => problems.push(`database: ${e.message || e.code}`));
  if (!diskWorks)
    await putAudio(".check", Buffer.from("ok")).then(
      () => (diskWorks = true),
      (e) => problems.push(`recordings: ${e.message}`),
    );
  if (problems.length) console.error("health check failed:", problems.join(" | "));
  return Response.json({ ok: !problems.length }, { status: problems.length ? 503 : 200 });
}
