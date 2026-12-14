import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

/** Recordings are private files on a disk that outlives deploys. Railway sets the path when a volume is attached. */
function folder() {
  const set = process.env.AUDIO_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH;
  if (set) return path.join(/* turbopackIgnore: true */ set, "recordings");
  // Without a volume, every deploy would silently erase the recordings. Better to refuse.
  if (process.env.NODE_ENV === "production") throw new Error("No disk for recordings: attach a Railway volume, or set AUDIO_DIR");
  return path.join(/* turbopackIgnore: true */ process.cwd(), ".data/audio");
}

export async function putAudio(key: string, data: Buffer) {
  const file = path.join(/* turbopackIgnore: true */ folder(), key);
  await mkdir(path.dirname(file), { recursive: true });
  // Rename is all or nothing, so a crash mid-write can't leave half a recording.
  await writeFile(`${file}.part`, data);
  await rename(`${file}.part`, file);
}

/** Deletes a folder of recordings. Fine to repeat. */
export const eraseAudio = (key: string) => rm(path.join(/* turbopackIgnore: true */ folder(), key), { recursive: true, force: true });

export async function getAudio(key: string): Promise<Buffer | null> {
  return readFile(path.join(/* turbopackIgnore: true */ folder(), key)).catch((e) => {
    if (e.code === "ENOENT") return null;
    throw e;
  });
}
