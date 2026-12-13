/**
 * `npm run demo`: the whole site on this computer with no keys. The AI is scripted: whatever you say,
 * the transcript, follow-ups and report are canned. Use it to look at screens, not to judge the AI.
 * Sign in at http://localhost:3000/auth/dev?email=team@demo.local
 */
import { execFileSync, spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { startFakes } from "./fakes.mts";

const PORT = process.env.PORT || "3000";
const FAKES = 3199;
const wav = `${tmpdir()}/demo-voice.wav`;
let voice = Buffer.alloc(0); // off macOS the site falls back to the browser's own voice
try {
  execFileSync("say", ["-o", wav, "--file-format=WAVE", "--data-format=LEI16@24000", "This is a demo voice. Your question is on the screen."]);
  voice = readFileSync(wav);
} catch {}
await startFakes(FAKES, voice);
const here = `http://localhost:${FAKES}`;
const env = {
  ...process.env, NODE_ENV: "development", DATABASE_URL: "", PGLITE_DIR: ".data/demo", TEAM_EMAILS: "team@demo.local",
  DEEPGRAM_API_KEY: "test-deepgram", DEEPGRAM_BASE_URL: here, ANTHROPIC_API_KEY: "test-anthropic", ANTHROPIC_BASE_URL: here,
  SUPABASE_URL: "", SUPABASE_SERVICE_KEY: "",
} as NodeJS.ProcessEnv;
const site = spawn("node", ["node_modules/next/dist/bin/next", "dev", "-p", PORT], { env, stdio: "inherit" });
const stop = () => (site.kill(), process.exit(0));
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
site.on("exit", (c) => process.exit(c ?? 0));
