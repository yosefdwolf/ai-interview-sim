/**
 * Asks for every key, checks it, saves it to .env.local and, if you like, sends it to Railway.
 *   npm run setup             fill in or change settings (Enter keeps what you have)
 *   npm run setup -- --check  test the saved settings without changing anything
 * Keys are never printed, and go only to the service they belong to and to Railway.
 */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { REQUIRED } from "../lib/env.ts";

const FILE = ".env.local";
const INTERVIEW_MODEL = process.env.INTERVIEW_MODEL || "gpt-6.2-sol";
type Verdict = { ok: boolean; say: string };

/** A tiny real request (a small fraction of a cent), because a good key on an account with no credit is the usual surprise. */
const openai = async (key: string): Promise<Verdict> => {
  const base = process.env.OPENAI_BASE_URL || "https://api.openai.com/v1";
  const r = await fetch(`${base}/responses`, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ model: INTERVIEW_MODEL, input: "Say ok.", reasoning: { effort: "low" }, max_output_tokens: 64, store: false }),
    signal: AbortSignal.timeout(20_000),
  });
  if (r.ok) return { ok: true, say: "Works, and the account has credit." };
  const { error } = (await r.json().catch(() => ({}))) as { error?: { code?: string } };
  if (r.status === 401) return { ok: false, say: "OpenAI doesn't accept this key." };
  if (r.status === 403 || r.status === 404) return { ok: false, say: `This key isn't allowed to use ${INTERVIEW_MODEL}. Create one with All permissions.` };
  if (error?.code === "insufficient_quota") return { ok: true, say: "The key is right, but the account has no credit. Interviews will fail until you add some." };
  throw new Error(String(r.status));
};
const deepgram = async (key: string): Promise<Verdict> => {
  const base = process.env.DEEPGRAM_BASE_URL || "https://api.deepgram.com";
  const r = await fetch(`${base}/v1/auth/grant`, { method: "POST", headers: { authorization: `Token ${key}`, "content-type": "application/json" }, body: "{}", signal: AbortSignal.timeout(10_000) });
  if (r.ok) return { ok: true, say: "Works, including live captions." };
  if (r.status === 401) return { ok: false, say: "Deepgram doesn't accept this key." };
  if (r.status === 403) return { ok: false, say: "This key can't do live captions. Create one with the Member role." };
  throw new Error(String(r.status));
};
const emails = async (list: string): Promise<Verdict> =>
  list.split(",").every((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim())) ? { ok: true, say: "" } : { ok: false, say: "Use full addresses with commas between them." };

interface Setting { key: string; ask: string; where?: string; secret?: boolean; optional?: boolean; test?(v: string): Promise<Verdict> }
const SETTINGS: Setting[] = [
  { key: "OPENAI_API_KEY", ask: "OpenAI API key", where: "platform.openai.com > API keys", secret: true, test: openai },
  { key: "DEEPGRAM_API_KEY", ask: "Deepgram API key", where: "console.deepgram.com > API Keys, Member role", secret: true, test: deepgram },
  {
    key: "GOOGLE_CLIENT_ID", ask: "Google client ID", where: "console.cloud.google.com > APIs & Services > Credentials",
    test: async (v) => (v.endsWith(".apps.googleusercontent.com") ? { ok: true, say: "" } : { ok: false, say: "It should end in .apps.googleusercontent.com." }),
  },
  {
    key: "GOOGLE_CLIENT_SECRET", ask: "Google client secret", where: "the same page", secret: true,
    test: async (v) => (v.includes("googleusercontent") ? { ok: false, say: "That's the client ID. The secret is the other value." } : { ok: true, say: "" }),
  },
  { key: "TEAM_EMAILS", ask: "Your team's Google addresses, with commas between them", where: "these accounts get Team view", test: emails },
  { key: "INSTRUCTOR_EMAILS", ask: "Instructor's Google address", where: "gets Team view too", optional: true, test: emails },
];

// Next.js expands $ in .env files, so it is stored escaped.
const load = (): Record<string, string> => {
  const out: Record<string, string> = {};
  if (!existsSync(FILE)) return out;
  for (const line of readFileSync(FILE, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m?.[2]) out[m[1]] = m[2].replace(/^(["'])(.*)\1$/, "$2").replace(/\\\$/g, "$");
  }
  return out;
};
/** Changes only the lines it has to, so comments and extra settings survive. */
const save = (values: Record<string, string>) => {
  const lines = existsSync(FILE) ? readFileSync(FILE, "utf8").replace(/\n+$/, "").split("\n") : ["# Written by npm run setup. Keep this file private: never commit or share it."];
  for (const [k, v] of Object.entries(values)) {
    const line = `${k}="${v.replace(/\$/g, "\\$")}"`;
    const at = lines.findIndex((l) => new RegExp(`^\\s*${k}\\s*=`).test(l));
    if (at < 0) lines.push(line);
    else lines[at] = line;
  }
  writeFileSync(FILE, `${lines.join("\n")}\n`, { mode: 0o600 });
  chmodSync(FILE, 0o600);
};

let hidden = false;
const screen = new Writable({ write: (chunk, _enc, next) => (hidden || process.stdout.write(chunk), next()) });
const rl = createInterface({ input: process.stdin, output: screen, terminal: process.stdin.isTTY });
const typed: string[] = [];
let waiting: ((line: string) => void) | null = null;
let closed = false;
rl.on("line", (l) => {
  if (!waiting) return void typed.push(l);
  const answer = waiting;
  waiting = null; // a pasted second line belongs to the next question
  answer(l);
});
rl.on("close", () => {
  closed = true;
  if (waiting) stop();
});
rl.on("SIGINT", () => stop());
function stop(): never {
  console.log("\nStopped. Anything already saved is kept; run npm run setup to carry on.");
  process.exit(1);
}
async function ask(question: string, secret = false) {
  if (closed) process.stdout.write(question);
  else {
    rl.setPrompt(question);
    rl.prompt();
  }
  hidden = secret;
  const line = typed.length ? typed.shift()! : closed ? stop() : await new Promise<string>((ok) => (waiting = ok));
  hidden = false;
  if (secret) console.log("");
  return line.trim();
}
const yes = async (q: string) => !/^n/i.test(await ask(`${q} [Y/n] `));

async function verdict(s: Setting, v: string): Promise<Verdict> {
  if (!s.test) return { ok: true, say: "" };
  return s.test(v).catch(() => ({ ok: true, say: "Couldn't check it just now." }));
}

async function fill(have: Record<string, string>) {
  console.log("Press Enter to keep a saved value. Keys stay hidden while you paste them.\n");
  for (const [i, s] of SETTINGS.entries()) {
    console.log(`${i + 1} of ${SETTINGS.length}. ${s.ask}${s.optional ? " (optional)" : ""}\n   ${s.where}`);
    for (;;) {
      const old = have[s.key];
      const answer = await ask(`   ${old ? (s.secret ? "[saved]" : `[${old}]`) : ""}> `, s.secret);
      const v = answer || old;
      if (!v) {
        if (s.optional) break;
        console.log("   This one is needed.");
        continue;
      }
      if (/\s/.test(v) && s.key.endsWith("KEY")) {
        console.log("   That has a space or line break in it. Copy it again.");
        continue;
      }
      const r = await verdict(s, v);
      if (r.say) console.log(`   ${r.ok ? "" : "✗ "}${r.say}`);
      if (!r.ok) {
        delete have[s.key];
        continue;
      }
      have[s.key] = v;
      save({ [s.key]: v }); // saved as you go, so stopping halfway loses nothing
      break;
    }
    console.log("");
  }
  if ((have.SESSION_SECRET ?? "").length < 32) {
    have.SESSION_SECRET = randomBytes(32).toString("base64url");
    save({ SESSION_SECRET: have.SESSION_SECRET });
  }
  console.log(`Saved to ${FILE}, which git ignores.\n`);
}

const railway = (args: string[], input?: string) => spawnSync("railway", args, { input, encoding: "utf8", timeout: 60_000 });

async function send(have: Record<string, string>) {
  if (railway(["--version"]).status !== 0) return console.log("To send these to Railway, install its CLI (brew install railway), then run this again.");
  const status = railway(["status"]);
  if (status.status !== 0 || /no linked project/i.test(status.stdout + status.stderr))
    return console.log("This folder isn't linked to a Railway project yet. Do step 1 of SETUP.md, then run this again.");
  console.log(`Railway:\n${status.stdout.trim().replace(/^/gm, "   ")}\n`);
  if (!(await yes("Send the settings to this project?"))) return;
  const linked = status.stdout.match(/^Linked service\s+(\S.*?)\s*$/m)?.[1];
  const service = (await ask(`Which service runs the site? [${linked ?? "web"}] `)) || linked || "web";
  const db = (await ask("Which service is the database? Or paste a postgres:// address. [Postgres] ")) || "Postgres";
  const values: Record<string, string> = { ...have, DATABASE_URL: /^postgres(ql)?:\/\//.test(db) ? db : `\${{${db}.DATABASE_URL}}` };
  const extras = ["INTERVIEW_MODEL", "REPORT_MODEL", "VOICE_MODEL", "APP_TIMEZONE", "GRADER_KEY"];
  const keys = [...new Set([...SETTINGS.map((s) => s.key), ...REQUIRED, ...extras])].filter((k) => values[k]);
  for (const k of keys) {
    // Through stdin, so a key never shows up in the list of running programs.
    const r = railway(["variable", "set", k, "--stdin", "--skip-deploys", "--service", service], values[k]);
    if (r.status !== 0) {
      console.log(`✗ ${k}: ${(r.stderr || r.stdout || "Railway didn't answer").trim().replaceAll(values[k], "…")}`);
      console.log("Nothing after this one was sent. Fix the problem and run this again.");
      process.exitCode = 1;
      return;
    }
    console.log(`✓ ${k}`);
  }
  console.log("\nAll sent. They take effect once you run: railway redeploy");
}

async function check(have: Record<string, string>) {
  for (const s of SETTINGS) {
    const v = have[s.key];
    const r = v ? await verdict(s, v) : { ok: !!s.optional, say: s.optional ? "Not set (optional)." : "Missing." };
    if (!r.ok) process.exitCode = 1;
    console.log(`${r.ok ? "✓" : "✗"} ${s.key}${r.say && `: ${r.say}`}`);
  }
}

const have = load();
if (process.argv.includes("--check")) await check(have);
else {
  await fill(have);
  await send(have);
}
rl.removeAllListeners("close");
rl.close();
