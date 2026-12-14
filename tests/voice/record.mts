/** npm run test:voice:record. A page for reading the lines aloud; the recordings become the test. */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { FOLDER, LINES, listen } from "./lines.mts";

const PORT = 3007;
mkdirSync(FOLDER, { recursive: true });

createServer(async (req, res) => {
  const json = (status: number, v: unknown) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(v));
  if (req.method !== "POST")
    return res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(readFileSync(new URL("record.html", import.meta.url), "utf8").replace("LINES_HERE", JSON.stringify(LINES)));
  if (req.headers.origin !== `http://${req.headers.host}`) return json(403, { error: "blocked" });
  try {
    const parts: Buffer[] = [];
    for await (const c of req) parts.push(c as Buffer);
    const form = await new Response(Buffer.concat(parts), { headers: { "content-type": req.headers["content-type"]! } }).formData();
    const n = Number(form.get("line"));
    if (!LINES[n]) return json(400, { error: "no such line" });
    const out: Record<string, unknown> = { expected: LINES[n][1] };
    await Promise.all(
      ["site", "raw"].map(async (kind) => {
        const f = form.get(kind);
        if (!(f instanceof Blob) || f.size < 500) return;
        const audio = Buffer.from(await f.arrayBuffer());
        const mime = f.type.split(";")[0];
        writeFileSync(`${FOLDER}/line-${n + 1}${kind === "raw" ? "-raw" : ""}.${mime.includes("mp4") ? "m4a" : "webm"}`, audio);
        out[kind] = await listen(audio, mime);
      }),
    );
    json(200, out);
  } catch (e) {
    console.error(e);
    json(500, { error: (e as Error).message });
  }
}).listen(PORT, "127.0.0.1", () => console.log(`Open http://localhost:${PORT} and read the lines aloud.`));
