/**
 * Runs the current analyzer over a Team view export and compares it with the saved reports (spec D2).
 *   OPENAI_API_KEY=... npm run reanalyze -- export-interviews-2026-12-16.json [--id <interview>] [--limit 5]
 * Edit the prompts in lib/ai/analyzer.ts and raise REPORT_VERSION first. Nothing is written to the database.
 */
import { readFileSync, writeFileSync } from "node:fs";

delete process.env.DATABASE_URL; // never log offline runs into the live database
process.env.PGLITE_DIR = "memory://";

const args = process.argv.slice(2);
const opt = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const file = args[0];
if (!file || file.startsWith("--")) {
  console.error("Usage: npm run reanalyze -- <export.json> [--id <interview>] [--limit <n>]");
  process.exit(1);
}
const env = process.env as Record<string, string>;
if (env.NODE_ENV === "production") env.NODE_ENV = "development";

async function main() {
  const { analyze, REPORT_VERSION } = await import("../lib/ai/analyzer");
  const data = JSON.parse(readFileSync(file, "utf8"));
  const picked = data.interviews
    .filter((i: any) => i.turns.some((t: any) => t.answered_at) && (!opt("--id") || i.id === opt("--id")))
    .slice(0, Number(opt("--limit") ?? Infinity));
  const results = [];
  for (const i of picked) {
    const turns = i.turns
      .filter((t: any) => t.answered_at)
      .map((t: any) => ({ id: t.id, position: t.position, questionIndex: t.question_index, kind: t.kind, prompt: t.prompt_text, transcript: t.transcript, words: t.words, audioMs: t.audio_ms }));
    const next = await analyze(undefined, i.target_role, turns, i.report?.content?.last);
    const list = (r: any) => (r ? r.fixes.map((f: any, n: number) => `    ${n + 1}. ${f.title} (answer ${f.answer})`).join("\n") : "    no report");
    console.log(`\n${i.id}  ${i.target_role ?? "no role"}, ${turns.length} answers`);
    console.log(`  before, ${i.report?.prompt_version ?? "none"}:\n${list(i.report?.content)}`);
    console.log(`  now, ${REPORT_VERSION}:\n${list(next)}`);
    results.push({ id: i.id, before: i.report?.content ?? null, after: next });
  }
  const out = `reanalysis-${Date.now()}.json`;
  writeFileSync(out, JSON.stringify(results, null, 2));
  console.log(`\nFull reports: ${out}`);
  process.exit(0);
}
main().catch((e) => (console.error(e), process.exit(1)));
