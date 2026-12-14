import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

const root = process.cwd();
const ID = "123.apps.googleusercontent.com";

/** Runs the real command in an empty folder, with stand-ins for OpenAI, Deepgram and the Railway CLI. */
async function setup(dir: string, lines: string[], args: string[] = []) {
  const server = createServer((req, res) => {
    const good = req.headers.authorization === "Bearer good-openai" || req.headers.authorization === "Token good-voice";
    res.writeHead(good ? 200 : req.headers.authorization === "Token weak-voice" ? 403 : 401).end("{}");
  }).listen(0);
  const base = `http://localhost:${(server.address() as AddressInfo).port}`;
  writeFileSync(`${dir}/railway`, `#!/bin/sh
case "$1" in
  --version) echo 5;;
  status) printf "Project:  demo\n\nLinked service\n\nmy-site\n    status: Online\n";;
  variable) echo "$@" >> "${dir}/args"; printf '%s=%s\\n' "$3" "$(cat)" >> "${dir}/sent";;
esac
`);
  chmodSync(`${dir}/railway`, 0o755);
  const env = { ...process.env, PATH: `${dir}:${process.env.PATH}`, OPENAI_BASE_URL: base, DEEPGRAM_BASE_URL: base };
  const r = await new Promise<{ code: number; out: string }>((ok) => {
    const p = execFile(`${root}/node_modules/.bin/tsx`, [`${root}/scripts/setup.mts`, ...args], { cwd: dir, env }, (e, so, se) => ok({ code: e ? Number(e.code) : 0, out: so + se }));
    p.stdin!.end(lines.map((l) => `${l}\n`).join(""));
  });
  server.close();
  return r;
}
const folder = () => mkdtempSync(path.join(tmpdir(), "setup-"));

test("setup checks keys, saves them privately and sends them to Railway", async () => {
  const dir = folder();
  const r = await setup(dir, ["bad-openai", "good-openai", "weak-voice", "good-voice", "nope", ID, "se$cret", "a@b.co, c@d.co", "", "y", "", ""]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /doesn't accept this key/);
  assert.match(r.out, /Member role\./);
  assert.match(r.out, /should end in/);
  for (const k of ["good-openai", "good-voice", "se$cret"]) assert.ok(!r.out.includes(k), `${k} was printed`);
  const saved = readFileSync(`${dir}/.env.local`, "utf8");
  assert.match(saved, /GOOGLE_CLIENT_SECRET="se\\\$cret"/);
  assert.equal(statSync(`${dir}/.env.local`).mode & 0o777, 0o600);
  const sent = readFileSync(`${dir}/sent`, "utf8");
  assert.match(sent, /^GOOGLE_CLIENT_SECRET=se\$cret$/m);
  assert.match(sent, /^DATABASE_URL=\$\{\{Postgres\.DATABASE_URL\}\}$/m);
  assert.match(sent, /^SESSION_SECRET=.{43}$/m);
  const argv = readFileSync(`${dir}/args`, "utf8");
  assert.match(argv, /--stdin --skip-deploys --service my-site/);
  assert.ok(!argv.includes("good-openai"), "keys stay off the command line");

  // Running it again keeps everything, including lines it doesn't know about.
  writeFileSync(`${dir}/.env.local`, `${saved}# mine\nAPP_TIMEZONE=America/Chicago\n`);
  const again = await setup(dir, ["", "", "", "", "", "", "n"]);
  assert.equal(again.code, 0, again.out);
  assert.equal(readFileSync(`${dir}/.env.local`, "utf8"), `${saved}# mine\nAPP_TIMEZONE=America/Chicago\n`);
  assert.equal((await setup(dir, [], ["--check"])).code, 0);
});

test("setup --check reports what is missing and changes nothing", async () => {
  const dir = folder();
  const r = await setup(dir, [], ["--check"]);
  assert.equal(r.code, 1);
  assert.match(r.out, /✗ OPENAI_API_KEY: Missing/);
  assert.ok(!existsSync(`${dir}/.env.local`));
});
