import { api, notFound } from "@/lib/http";
import { audioFor } from "@/lib/interviews";
import { getAudio } from "@/lib/storage";

export const GET = api(async (req, user, { id }) => {
  const { path, mime } = await audioFor(user, id);
  const data = await getAudio(path);
  if (!data) throw notFound();
  const headers: Record<string, string> = { "content-type": mime, "accept-ranges": "bytes", "cache-control": "private, no-store" };
  // Safari will not play audio unless byte ranges work.
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (!m || (!m[1] && !m[2])) return new Response(new Uint8Array(data), { headers });
  const start = m[1] ? Number(m[1]) : Math.max(0, data.length - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), data.length - 1) : data.length - 1;
  if (start > end) return new Response(null, { status: 416, headers: { "content-range": `bytes */${data.length}` } });
  return new Response(new Uint8Array(data.subarray(start, end + 1)), {
    status: 206,
    headers: { ...headers, "content-range": `bytes ${start}-${end}/${data.length}` },
  });
});
