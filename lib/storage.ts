import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const bucket = () => process.env.AUDIO_BUCKET || "answers";

function remote() {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (url && key) return { base: `${url}/storage/v1`, headers: { apikey: key, authorization: `Bearer ${key}` } };
  if (process.env.NODE_ENV === "production") throw new Error("SUPABASE_URL and SUPABASE_SERVICE_KEY are not set");
  return null;
}

const localPath = (key: string) => path.join(/* turbopackIgnore: true */ process.cwd(), ".data/audio", key);

export async function putAudio(key: string, data: Buffer, mime: string) {
  const r = remote();
  if (!r) {
    await mkdir(path.dirname(localPath(key)), { recursive: true });
    return writeFile(localPath(key), data);
  }
  const send = () =>
    fetch(`${r.base}/object/${bucket()}/${key}`, {
      method: "POST",
      headers: { ...r.headers, "content-type": mime, "x-upsert": "true" },
      body: new Uint8Array(data),
      signal: AbortSignal.timeout(15_000),
    });
  let res = await send();
  if (!res.ok) {
    // First upload on a new project: create the bucket, private, then try again.
    await fetch(`${r.base}/bucket`, {
      method: "POST",
      headers: { ...r.headers, "content-type": "application/json" },
      body: JSON.stringify({ id: bucket(), name: bucket(), public: false }),
      signal: AbortSignal.timeout(10_000),
    });
    res = await send();
  }
  if (!res.ok) throw new Error(`Audio storage returned ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

export async function getAudio(key: string): Promise<Buffer | null> {
  const r = remote();
  if (!r) return readFile(localPath(key)).catch(() => null);
  const res = await fetch(`${r.base}/object/authenticated/${bucket()}/${key}`, {
    headers: r.headers,
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  return res.ok ? Buffer.from(await res.arrayBuffer()) : null;
}
