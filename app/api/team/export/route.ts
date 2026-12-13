import { query } from "@/lib/db";
import { api } from "@/lib/http";

export const maxDuration = 120;

/** Streams one interview at a time, so the file can outgrow memory and the platform's response limit. */
export const GET = api(
  async () => {
    const ids = await query("select id from interviews order by started_at");
    const enc = new TextEncoder();
    let n = 0;
    const body = new ReadableStream({
      async pull(c) {
        if (n === 0) c.enqueue(enc.encode(`{"exportedAt":${JSON.stringify(new Date().toISOString())},"interviews":[\n`));
        if (n >= ids.length) {
          c.enqueue(enc.encode("\n]}\n"));
          return c.close();
        }
        const id = ids[n].id;
        const [[interview], turns, [report], [rating], calls] = await Promise.all([
          query("select i.*, u.name as user_name, u.email as user_email from interviews i join users u on u.id = i.user_id where i.id = $1", [id]),
          query("select * from turns where interview_id = $1 order by position", [id]),
          query("select * from reports where interview_id = $1", [id]),
          query("select * from ratings where interview_id = $1", [id]),
          query("select * from ai_calls where interview_id = $1 order by created_at", [id]),
        ]);
        c.enqueue(enc.encode((n++ ? ",\n" : "") + JSON.stringify({ ...interview, turns, report: report ?? null, rating: rating ?? null, ai_calls: calls })));
      },
    });
    const day = new Date().toISOString().slice(0, 10);
    return new Response(body, {
      headers: { "content-type": "application/json", "content-disposition": `attachment; filename="export-interviews-${day}.json"`, "cache-control": "no-store" },
    });
  },
  { staff: true },
);
