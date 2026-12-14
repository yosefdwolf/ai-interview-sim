/** npm run test:voice. Real recordings, real Deepgram and OpenAI: are the filler words caught? Costs about 10 cents. */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { FOLDER, LINES, listen } from "./lines.mts";

const files = existsSync(FOLDER) ? readdirSync(FOLDER).filter((f) => /^line-\d+\.(webm|m4a|mp3|wav)$/.test(f)) : [];
if (!files.length) {
  console.log("No recordings yet. Run npm run test:voice:record and read the lines aloud.");
  process.exit(1);
}
const MIME: Record<string, string> = { webm: "audio/webm", m4a: "audio/mp4", mp3: "audio/mpeg", wav: "audio/wav" };
let caught = 0, total = 0, mistakes = 0;
for (const file of files.sort((a, b) => parseInt(a.slice(5)) - parseInt(b.slice(5)))) {
  const [text, expected] = LINES[parseInt(file.slice(5)) - 1] ?? [];
  if (!text || !expected) continue;
  const r = await listen(readFileSync(`${FOLDER}/${file}`), MIME[file.split(".")[1]]);
  const missed: string[] = [], extra: string[] = [];
  for (const word of new Set([...Object.keys(expected), ...Object.keys(r.caught)])) {
    const want = expected[word] ?? 0, got = r.caught[word] ?? 0;
    total += want;
    caught += Math.min(want, got);
    mistakes += Math.max(0, got - want);
    if (got < want) missed.push(word);
    if (got > want) extra.push(word);
  }
  const ok = !missed.length && !extra.length;
  console.log(`${ok ? "ok  " : "FAIL"}  ${text}${missed.length ? `\n      missed: ${missed.join(", ")}` : ""}${extra.length ? `\n      tagged by mistake: ${extra.join(", ")}` : ""}${ok ? "" : `\n      heard: ${r.words.join(" ")}`}`);
}
console.log(`\nCaught ${caught} of ${total} filler words, ${mistakes} tagged by mistake`);
// The report promises the count is within one or two, so allow one miss in ten.
process.exit(caught / total >= 0.9 && mistakes <= 1 ? 0 : 1);
