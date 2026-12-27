/**
 * Drives the production build in Chrome with a fake microphone. Needs macOS (`say`), Chrome and
 * Postgres binaries; uses a throwaway database and local stand-ins for the AI services.
 *   npm run test:e2e            SKIP_BUILD=1 reuses the last test build
 *   BUILD_ONLY=1 stops after the build. Then SKIP_BUILD=1 SHARD=1/3 (and 2/3, 3/3) can run at once.
 */
import assert from "node:assert/strict";
import { execFile, execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { SignJWT } from "jose";
import pg from "pg";
import { chromium, type Page } from "playwright-core";
import { control, startFakes } from "./fakes.mts";

const [shard, shards] = (process.env.SHARD ?? "1/1").split("/").map(Number);
const PORT = 3101 + shard * 10, FAKES = PORT + 1, PG = PORT + 2;
const SITE = `http://localhost:${PORT}`;
const SECRET = "test-secret-test-secret-test-secret-0123";
const shots = path.resolve("test-results");
const tmp = mkdtempSync(path.join(tmpdir(), "interview-e2e-"));
mkdirSync(shots, { recursive: true });

const env = {
  PATH: process.env.PATH, HOME: process.env.HOME, NODE_ENV: "production",
  DATABASE_URL: `postgres://postgres@127.0.0.1:${PG}/postgres`,
  SESSION_SECRET: SECRET, TEAM_EMAILS: "team@test.dev", INSTRUCTOR_EMAILS: "prof@test.dev",
  DEEPGRAM_API_KEY: "test-deepgram", DEEPGRAM_BASE_URL: `http://localhost:${FAKES}`,
  OPENAI_API_KEY: "test-openai", OPENAI_BASE_URL: `http://localhost:${FAKES}/v1`,
  AUDIO_DIR: `${tmp}/disk`, GOOGLE_CLIENT_ID: "test-google", GOOGLE_CLIENT_SECRET: "test-google-secret",
  GRADER_KEY: "a key made up for this test",
} as NodeJS.ProcessEnv;

// The build fixes which caption addresses pages may use, so it allows every shard's.
const captionHosts = [1, 2, 3].map((n) => `ws://localhost:${3102 + n * 10}`).join(" ");
if (!process.env.SKIP_BUILD) execFileSync("npx", ["next", "build"], { env: { ...env, DEEPGRAM_BASE_URL: captionHosts }, stdio: ["ignore", "ignore", "inherit"] });
if (process.env.BUILD_ONLY) process.exit(0);

const sound = (text: string, name: string, rate = 44100) => {
  const f = path.join(tmp, name);
  execFileSync("say", ["-o", f, "--file-format=WAVE", `--data-format=LEI16@${rate}`, text]);
  return f;
};
const mic = sound("So last year I worked with Marguerite on a library app, and we had thirty seven bugs to fix before the launch, and I wrote a script.", "mic.wav");
const voice = readFileSync(sound("Tell me more.", "voice.wav", 24000));

execFileSync("initdb", ["-D", `${tmp}/pg`, "-U", "postgres", "-A", "trust"], { stdio: "ignore" });
const postgres = spawn("postgres", ["-D", `${tmp}/pg`, "-p", String(PG), "-k", "", "-h", "127.0.0.1"], { stdio: "ignore", env: { ...process.env, LC_ALL: "C" } });
const stopFakes = await startFakes(FAKES, voice);
const site = spawn("node", ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], { env, stdio: ["ignore", "pipe", "pipe"] });
let serverLog = "";
site.stdout.on("data", (d) => (serverLog += d));
site.stderr.on("data", (d) => (serverLog += d));
const db = new pg.Pool({ connectionString: env.DATABASE_URL });
db.on("error", () => {});
for (let i = 0; ; i++) {
  if (await fetch(`${SITE}/setup`).then((r) => r.ok, () => false)) break;
  if (i > 60) throw new Error(`Site did not start:\n${serverLog}`);
  await new Promise((r) => setTimeout(r, 500));
}

const args = ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${mic}`, "--autoplay-policy=user-gesture-required"];
const browser = await chromium.launch({ channel: "chrome", args });
const problems: string[] = [];

async function person(email: string, opts: { accepted?: boolean; phone?: boolean; mic?: boolean } = {}) {
  // Make sure the schema exists, then create the account the way a Google sign-in would.
  const id = randomUUID();
  await fetch(`${SITE}/setup`, { redirect: "manual", headers: { cookie: `session=${await token(id)}` } });
  await db.query("insert into users (id, google_sub, email, name, notice_accepted_at) values ($1, $2, $3, $4, $5)", [id, email, email, email.split("@")[0], opts.accepted === false ? null : new Date()]);
  const ctx = await browser.newContext({ baseURL: SITE, ...(opts.phone ? { viewport: { width: 375, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1200, height: 850 } }) });
  if (opts.mic !== false) await ctx.grantPermissions(["microphone"]);
  await ctx.addCookies([{ name: "session", value: await token(id), url: SITE, httpOnly: true, sameSite: "Lax" }]);
  const page = await ctx.newPage();
  page.on("console", (m) => m.type() === "error" && !/status of (4|5)\d\d|ERR_INTERNET_DISCONNECTED/.test(m.text()) && problems.push(`${email}: ${m.text()}`));
  page.on("pageerror", (e) => problems.push(`${email}: ${e.message}`));
  return { id, ctx, page };
}
const token = (id: string) => new SignJWT({}).setProtectedHeader({ alg: "HS256" }).setSubject(id).setExpirationTime("1h").sign(new TextEncoder().encode(SECRET));
const shot = (p: Page, name: string) => p.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
const noSideScroll = async (p: Page) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${p.url()} scrolls sideways`);

async function begin(page: Page, role = "") {
  await page.goto("/setup");
  if (role) await page.getByLabel("Target role").fill(role);
  assert.ok(await page.getByRole("button", { name: "Start interview" }).isDisabled(), "Start is locked before the microphone check");
  await page.getByRole("button", { name: "Turn on microphone" }).click();
  await page.getByText("We can hear you.").waitFor();
  await page.getByRole("button", { name: "Start interview" }).click();
  await page.waitForURL(/\/interview\//);
  return page.url().split("/").pop()!;
}
const yourTurn = (page: Page) => page.getByText(/^Your turn\. /).waitFor();
async function answer(page: Page, ms = 1500) {
  await yourTurn(page);
  await page.waitForTimeout(ms);
  await page.getByRole("button", { name: "Done answering" }).click();
  await page.getByText(/^Your turn\. /).waitFor({ state: "detached" });
}

let passed = 0, failed = 0, seen = 0;
async function check(name: string, fn: () => Promise<void>) {
  if (process.env.ONLY && !name.includes(process.env.ONLY)) return;
  if (seen++ % shards !== shard - 1) return;
  control.answers = []; control.fail = {}; control.delayMs = {}; control.captionsUp = true;
  const t = Date.now();
  try {
    await fn();
    passed++;
    console.log(`ok    ${name} (${((Date.now() - t) / 1000).toFixed(1)}s)`);
  } catch (e) {
    failed++;
    console.log(`FAIL  ${name}\n      ${(e as Error).message.split("\n").slice(0, 6).join("\n      ")}`);
    for (const c of browser.contexts()) for (const p of c.pages()) console.log("      at", p.url(), (await p.locator("#main").innerText().catch(() => "")).slice(0, 300).replace(/\n+/g, " | ")), await p.screenshot({ path: `${shots}/fail-${shard}-${failed}.png` }).catch(() => {});
  }
  for (const c of browser.contexts()) await c.close();
}

try {
  await check("1. signed out, Setup and History show sign-in and nothing else", async () => {
    const page = await (await browser.newContext({ baseURL: SITE })).newPage();
    for (const p of ["/setup", "/history", "/team", `/interviews/${randomUUID()}`]) {
      await page.goto(p);
      assert.match(page.url(), /\/signin\?next=/);
      await page.getByRole("link", { name: "Sign in with Google" }).waitFor();
    }
    for (const p of ["/", "/example", "/guide", "/privacy"]) assert.equal((await page.goto(p))!.status(), 200);
    assert.equal((await page.request.get(`/api/team/export`)).status(), 401);
    assert.equal((await page.request.get(`/auth/dev?email=team@test.dev`, { maxRedirects: 0 })).status(), 404, "dev sign-in is off in production");
  });

  await check("2. a new account must accept the notice", async () => {
    const { page } = await person("new@test.dev", { accepted: false });
    await page.goto("/history");
    assert.match(page.url(), /\/notice/);
    assert.equal((await page.request.post("/api/interviews", { data: { length: 3 } })).status(), 403);
    await shot(page, "notice");
    await page.getByRole("button", { name: "I accept" }).click();
    await page.waitForURL(/\/history$/);
  });

  await check("3, 4, 5, 6, 8, 10, 11, 13. a full Short interview", async () => {
    const { page, ctx } = await person("ann@test.dev");
    const id = await begin(page, "Software intern");
    await page.getByText("The interviewer is speaking").waitFor();
    await yourTurn(page);
    await page.getByText(/worked with Marguerite/).waitFor(); // live captions
    await shot(page, "interview");
    await page.waitForTimeout(15_000);
    assert.ok(await page.getByRole("button", { name: "Done answering" }).isEnabled(), "a long wait does not end the turn");
    control.answers = ["Um so I um worked with Marguerite {15} and um we had um 37 bugs um to fix."];
    const t = Date.now();
    await page.getByRole("button", { name: "Done answering" }).click();
    await page.getByText("You mentioned Marguerite").waitFor();
    await page.getByText("The interviewer is speaking").waitFor();
    assert.ok(Date.now() - t < 5000, "the next question starts within 5 seconds");
    await page.getByText("Your earlier answers (1)").click();
    await page.locator(".said").getByText("37 bugs um to fix").waitFor();
    await yourTurn(page);
    await shot(page, "earlier-answers");
    // Question 1 gets two follow-ups, questions 2 and 3 get one: 7 answers in all.
    for (let i = 0; i < 6; i++) await answer(page);
    const ended = Date.now();
    await page.getByText("Thanks for talking with me today").waitFor();
    await page.waitForURL(/\/interviews\//);
    await page.getByRole("heading", { name: "Top 3 things to fix" }).waitFor();
    assert.ok(Date.now() - ended < 60_000);
    assert.equal(await page.locator(".fixes li").count(), 3);
    await page.getByText("Getting there", { exact: true }).waitFor(); // the grade, 3 of 5
    assert.equal(await page.locator("article.answer").count(), 7);
    assert.equal(await page.locator("article blockquote").count(), 7);
    const first = page.locator("#answer-1");
    assert.match(await first.locator("dl").innerText(), /Filler words\s+6\b/);
    assert.match(await first.locator("dl").innerText(), /Answer length[\s\S]*Rambling[\s\S]*Time to start/);
    assert.equal(await page.getByText("words nobody ever said here").count(), 0, "a made-up quote is replaced");
    assert.ok((await page.locator(".fixes a").last().innerText()).includes("answer 7"), "a fix cannot point past the last answer");
    assert.match(await first.locator(".script").innerText(), /\[15 sec pause\]/);
    await first.getByRole("button", { name: "Play recording" }).click();
    await first.getByRole("button", { name: "Pause" }).waitFor();
    await page.waitForFunction(() => document.querySelector("audio")!.currentTime > 0.3);
    await first.locator("[data-w]").nth(3).click();
    await page.waitForFunction(() => document.querySelector("audio")!.currentTime > 2);
    await page.locator("audio").first().evaluate((a: HTMLAudioElement) => a.pause());
    await page.getByRole("button", { name: "4", exact: true }).click();
    await page.getByText("Saved. Thank you.").waitFor();
    await shot(page, "report");

    const text = async () => (await page.locator("#main").innerText()).replace(/\d+:\d\d \/ /g, "");
    await page.reload();
    const before = await text();
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.waitForURL(`${SITE}/`);
    await page.goto("/history");
    assert.match(page.url(), /signin/);
    const [{ id: owner }] = (await db.query("select id from users where email = 'ann@test.dev'")).rows;
    await ctx.addCookies([{ name: "session", value: await token(owner), url: SITE }]);
    await page.goto("/history");
    await shot(page, "history");
    await page.getByRole("link", { name: "Open" }).click();
    await page.getByRole("heading", { name: "Top 3 things to fix" }).waitFor();
    assert.equal(await text(), before, "the saved report is unchanged");

    const [turn] = (await db.query("select id from turns where interview_id = $1 order by position", [id])).rows;
    const range = await page.request.get(`/api/turns/${turn.id}/audio`, { headers: { range: "bytes=0-1" } });
    assert.equal(range.status(), 206);
    const bob = await person("bob@test.dev");
    assert.equal((await bob.page.goto(`/interviews/${id}`))!.status(), 404);
    assert.equal(await bob.page.getByText("Marguerite").count(), 0);
    for (const u of [`/api/turns/${turn.id}/audio`, `/api/turns/${turn.id}/speech`, `/api/interviews/${id}`, "/api/team/export"]) assert.equal((await bob.page.request.get(u)).status(), 404, u);
    for (const u of ["report", "end", "resume", "captions"]) assert.equal((await bob.page.request.post(`/api/interviews/${id}/${u}`)).status(), u === "resume" ? 409 : 404, u);
    assert.equal((await bob.page.request.delete(`/api/interviews/${id}`)).status(), 404);
    assert.equal((await bob.page.goto("/team"))!.status(), 404);

    await page.goto("/history");
    await page.getByRole("button", { name: "Delete this interview" }).click();
    await page.getByRole("button", { name: "Delete", exact: true }).last().click();
    await page.getByText("Nothing here yet").waitFor();
    assert.equal((await page.goto(`/interviews/${id}`))!.status(), 404);

    const team = await person("team@test.dev");
    await team.page.goto("/team");
    await team.page.locator("td", { hasText: "deleted by user" }).waitFor();
    await shot(team.page, "team");
    const [dl] = await Promise.all([team.page.waitForEvent("download"), team.page.getByRole("link", { name: "Export interviews" }).click()]);
    const file = `${tmp}/export.json`;
    await dl.saveAs(file);
    const data = JSON.parse(readFileSync(file, "utf8"));
    const mine = data.interviews.find((i: any) => i.id === id);
    assert.ok(mine.deleted_at && mine.turns.length === 7 && mine.report.content.fixes.length === 3 && mine.rating.score === 4 && mine.ai_calls.length > 15);
    await team.page.goto(`/interviews/${id}`);
    await team.page.getByRole("heading", { name: "AI call log" }).waitFor();
    await team.page.getByText("deleted by the user").waitFor();
    await team.page.getByRole("button", { name: "Write the report again" }).click();
    await team.page.getByRole("dialog").getByRole("button", { name: "Write it again" }).click();
    await team.page.getByText("Done. This is the new report.").waitFor();
    assert.equal((await db.query("select count(*)::int as n from ai_calls where interview_id = $1 and step = 'report'", [id])).rows[0].n, 8, "three reviews and one summary, twice");
    assert.equal((await bob.page.request.post(`/api/interviews/${id}/report?again=1`)).status(), 404, "only the team can redo a report");
    // Spec D2: the export alone is enough to run the analyzer again.
    const { stdout: out } = await promisify(execFile)(path.resolve("node_modules/.bin/tsx"), [path.resolve("scripts/reanalyze.ts"), file, "--id", id], { env, cwd: tmp });
    assert.match(out, /Fix number 1/);
  });

  await check("the AI reviewer signs in with the class key and types a whole interview", async () => {
    // No microphone, no Google, and a browser that never lets sound start: the worst case.
    const other = await chromium.launch({ channel: "chrome", args: ["--deny-permission-prompts"] });
    const ctx = await other.newContext({ baseURL: SITE, viewport: { width: 1200, height: 850 } });
    const page = await ctx.newPage();
    const sources: Promise<string>[] = [];
    page.on("response", (r) => sources.push(r.text().catch(() => "")));
    page.on("pageerror", (e) => problems.push(`grader: ${e.message}`));
    const enter = async (key: string) => {
      await page.goto("/grader");
      await page.getByLabel("Class key").fill(key);
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
    };
    try {
      await page.goto("/grader");
      await shot(page, "grader");
      await enter("not the key");
      await page.getByText("That class key isn’t right").waitFor();
      assert.equal((await ctx.cookies()).filter((c) => c.name === "session").length, 0, "a wrong key does not sign in");
      await shot(page, "grader-wrong");
      assert.equal((await page.request.post("/auth/grader", { form: { key: env.GRADER_KEY! }, headers: { origin: "https://evil.example" }, maxRedirects: 0 })).status(), 403);

      await enter(env.GRADER_KEY!);
      await page.getByRole("button", { name: "I accept" }).click();
      await page.waitForURL(/\/setup$/);
      assert.equal(await page.getByRole("link", { name: "Team view" }).count(), 0);
      assert.equal((await page.request.get("/team")).status(), 404);
      assert.equal((await page.request.get("/api/team/export")).status(), 404);
      const [{ id: grader }] = (await db.query("select id from users where name = 'AI Grader'")).rows;
      for (let i = 0; i < 4; i++) await db.query("insert into interviews (id, user_id, length, status, ended_at, deleted_at) values ($1, $2, 3, 'completed', now(), now())", [randomUUID(), grader]);
      await page.reload();
      await page.getByText("No daily limit on your account.").waitFor();
      assert.match(await (await page.request.get("/setup")).text(), /<button[^>]*disabled=""[^>]*>Start interview/, "Start waits for the page's code to load");
      await shot(page, "grader-setup");
      await page.getByLabel("Target role").fill("Nurse");
      // A scripted click, which browsers don't count as permission to play sound.
      await page.getByRole("button", { name: "Start interview" }).evaluate((b: HTMLButtonElement) => b.click());
      await page.waitForURL(/\/interview\//);
      const id = page.url().split("/").pop()!;
      const begin = page.getByRole("button", { name: "Begin" });
      await begin.or(page.getByLabel("Your answer")).waitFor();
      if (await begin.isVisible()) await begin.click();
      const say = async (text: string) => {
        const box = page.getByLabel("Your answer");
        await page.getByText(/^Your turn\. /).waitFor();
        assert.ok(await page.getByRole("button", { name: "Done answering" }).isDisabled(), "an empty answer can't be sent");
        await box.fill(text);
        assert.ok(await page.getByRole("button", { name: "Done answering" }).isEnabled(), "Done answering works as soon as there is text");
        await page.getByRole("button", { name: "Done answering" }).click();
        await page.getByText(/^Your turn\. /).waitFor({ state: "detached" });
      };
      await say("Um last year I um worked with Marguerite on a library app and basically we had 37 bugs. I sorted them by risk.");
      await page.getByText("You mentioned Marguerite").waitFor();
      await page.getByText("Your turn. Type your answer").waitFor();
      await page.getByText("Your earlier answers (1)").click();
      await page.getByText("I sorted them by risk.").waitFor();
      await shot(page, "grader-interview");

      // Leaving and coming back works like it does for anyone.
      page.on("dialog", (d) => void d.accept());
      await page.goto("/history");
      await page.getByRole("link", { name: "Continue it" }).click();
      await page.getByRole("button", { name: "Continue the interview" }).click();
      await say("...");
      await page.getByText("no words in it").waitFor();
      control.fail.followup = 2;
      await say("I talked with Marguerite every morning and wrote the list myself.");
      await page.getByText("Your answer is safe").waitFor();
      await page.getByRole("button", { name: "Send my answer again" }).click();
      for (let i = 0; i < 5; i++) await say("I wrote the plan with Marguerite and we finished on time.");
      await page.getByRole("heading", { name: "Top 3 things to fix" }).waitFor();
      assert.equal(await page.locator("article.answer").count(), 7);
      assert.match(await page.locator("#answer-1 dl").innerText(), /Filler words\s+3\b/);
      await page.getByText("These answers were typed").waitFor();
      assert.equal(await page.getByRole("button", { name: "Play recording" }).count(), 0);
      assert.equal(control.seen.filter((s) => s.step === "listen" && s.body.bytes === 0).length, 0, "typed answers are not sent to be transcribed");
      await shot(page, "grader-report");
      await page.goto("/history");
      await page.getByRole("link", { name: "Open" }).waitFor();
      await page.getByRole("button", { name: "Delete this interview" }).click();
      await page.getByRole("button", { name: "Delete", exact: true }).last().click();
      await page.getByText("Nothing here yet").waitFor();
      assert.equal((await page.request.get(`/interviews/${id}`)).status(), 404);
      // Signing out and in again reaches the same account.
      await page.getByRole("button", { name: "Sign out" }).click();
      await page.waitForURL(`${SITE}/`);
      await enter(env.GRADER_KEY!);
      await page.waitForURL(/\/setup$/);
      assert.equal((await db.query("select count(*)::int as n from users where name = 'AI Grader'")).rows[0].n, 1);
      assert.ok(!(await Promise.all(sources)).join("\n").includes(env.GRADER_KEY!), "the key is never in a page");
    } finally {
      await other.close();
    }

    // Everyone else still has to speak.
    const { page: plain } = await person("zed@test.dev");
    const { id } = await (await plain.request.post("/api/interviews", { data: { length: 3 } })).json();
    const [turn] = (await db.query("select id from turns where interview_id = $1", [id])).rows;
    const typed = await plain.request.post(`/api/interviews/${id}/answers`, { multipart: { turnId: turn.id, typed: "I would rather type this answer." } });
    assert.equal(typed.status(), 403);
    await plain.goto("/setup");
    assert.ok(await plain.getByRole("button", { name: "Start interview" }).isDisabled());
  });

  await check("7. ending after one answer gives a report on it", async () => {
    const { page } = await person("cat@test.dev");
    await begin(page);
    await yourTurn(page);
    await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "End interview" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "End interview" }).click();
    await page.getByRole("heading", { name: "Top 3 things to fix" }).waitFor();
    assert.equal(await page.locator("article.answer").count(), 1);
    await page.getByText(/Ended early/).waitFor();
  });

  await check("9. the fourth interview of the day is refused, and failed ones are free", async () => {
    const { page, id } = await person("dan@test.dev");
    const add = (status: string) => db.query("insert into interviews (id, user_id, length, status, ended_at) values ($1, $2, 3, $3, now())", [randomUUID(), id, status]);
    await add("failed"); await add("completed"); await add("ended_early");
    // Two tabs racing for the last one: only one may win.
    const r = await Promise.all([1, 2].map(() => page.request.post("/api/interviews", { data: { length: 3 } })));
    assert.deepEqual(r.map((x) => x.status()).sort(), [200, 429]);
    await page.goto("/setup");
    await page.getByText("You’ve used all 3 interviews for today.").waitFor();
    await page.getByText(/start again \w+day/).waitFor();
    assert.ok(await page.getByRole("button", { name: "Start interview" }).isDisabled());
    await shot(page, "capped");
  });

  await check("12. a blocked microphone shows instructions and Start stays locked", async () => {
    const other = await chromium.launch({ channel: "chrome", args: ["--deny-permission-prompts"] });
    const ctx = await other.newContext({ baseURL: SITE });
    const { id } = await person("eve@test.dev");
    await ctx.addCookies([{ name: "session", value: await token(id), url: SITE }]);
    const page = await ctx.newPage();
    await page.goto("/setup");
    const on = page.getByRole("button", { name: /Turn on microphone|Try again/ });
    await on.click();
    await page.getByText(/blocking the microphone|No microphone found/).waitFor();
    assert.ok(await page.getByRole("button", { name: "Start interview" }).isDisabled());
    await shot(page, "mic-blocked");
    await other.close();
  });

  await check("14. no keys in anything the browser receives", async () => {
    const { page } = await person("fay@test.dev");
    const bodies: Promise<string>[] = [];
    page.on("response", (r) => bodies.push(r.text().catch(() => "")));
    await begin(page);
    await yourTurn(page);
    const all = (await Promise.all(bodies)).join("\n");
    for (const k of ["test-deepgram", "test-openai", "test-google-secret", SECRET]) assert.ok(!all.includes(k), `${k} reached the browser`);
  });

  await check("an empty answer is asked for again", async () => {
    const { page } = await person("gus@test.dev");
    await begin(page);
    control.answers = [""];
    await answer(page);
    await page.getByText("We didn't catch any words").waitFor();
    await yourTurn(page);
    await answer(page);
    await page.getByText("You mentioned Marguerite").waitFor();
  });

  await check("an AI failure is retried, then the answer can be sent again, then the interview fails", async () => {
    const { page } = await person("hal@test.dev");
    const id = await begin(page);
    control.fail.listen = 1;
    await answer(page);
    await page.getByText("You mentioned Marguerite").waitFor();
    // A short outage: both tries fail, the answer is kept, and sending it again carries on.
    control.fail.followup = 2;
    await answer(page);
    await page.getByText("Your answer is safe").waitFor();
    await shot(page, "send-again");
    await page.getByRole("button", { name: "Send my answer again" }).click();
    await page.getByText("Your answer is safe").waitFor({ state: "detached" });
    await yourTurn(page);
    assert.equal((await db.query("select count(*)::int as n from turns where interview_id = $1", [id])).rows[0].n, 3, "one follow-up, not two");
    // A longer one.
    control.fail.listen = 4;
    await answer(page);
    await page.getByText("Your answer is safe").waitFor();
    await page.getByRole("button", { name: "Send my answer again" }).click();
    await page.getByText("saved as failed").waitFor();
    await shot(page, "failed");
    const { rows } = await db.query("select status from interviews where id = $1", [id]);
    assert.equal(rows[0].status, "failed");
    assert.equal((await db.query("select count(*)::int as n from ai_calls where interview_id = $1 and error is not null", [id])).rows[0].n, 7);
    await page.getByRole("link", { name: "See a report on" }).click();
    await page.getByRole("heading", { name: "Top 3 things to fix" }).waitFor();
    assert.equal(await page.locator("article.answer").count(), 2, "the answer that was captured is kept");
    await page.goto("/setup");
    await page.getByRole("button", { name: "Turn on microphone" }).click();
    await page.getByText("3 of 3 interviews left today").waitFor();
  });

  await check("Skip works before the voice arrives, and a double click does not send an empty answer", async () => {
    const { page } = await person("pam@test.dev");
    control.delayMs.speak = 2500;
    await begin(page);
    await page.getByRole("button", { name: "Skip to my answer" }).dblclick();
    await page.getByText(/^Your turn\. /).waitFor({ timeout: 1500 });
    await page.waitForTimeout(3500);
    assert.ok(await page.getByText(/^Your turn\. /).isVisible(), "the late voice is dropped and nothing was sent");
  });

  await check("questions that cannot be written are reported on Setup", async () => {
    const { page } = await person("ian@test.dev");
    control.fail.plan = 2;
    await page.goto("/setup");
    await page.getByRole("button", { name: "Turn on microphone" }).click();
    await page.getByText("We can hear you.").waitFor();
    await page.getByRole("button", { name: "Start interview" }).click();
    await page.getByText("This doesn't count toward today's limit").waitFor();
  });

  await check("a dropped connection keeps the recording and sends it again", async () => {
    const { page, ctx } = await person("joy@test.dev");
    await begin(page);
    await yourTurn(page);
    await page.waitForTimeout(1200);
    await ctx.setOffline(true);
    await page.getByRole("button", { name: "Done answering" }).click();
    await page.getByText("can't reach the site").waitFor();
    await shot(page, "offline");
    await ctx.setOffline(false);
    await page.getByRole("button", { name: "Send my answer again" }).click();
    await page.getByText("You mentioned Marguerite").waitFor();
  });

  await check("closing the tab ends the interview early, and it can be picked up again", async () => {
    const { page, id: user } = await person("kim@test.dev");
    const id = await begin(page);
    await answer(page);
    await page.getByText("You mentioned Marguerite").waitFor();
    page.on("dialog", (d) => void d.accept());
    await page.goto("/history");
    await page.getByText("Ended early").waitFor();
    assert.equal((await db.query("select end_reason from interviews where user_id = $1", [user])).rows[0].end_reason, "connection_lost");
    await page.getByRole("link", { name: "Open" }).click();
    await page.getByText("This interview was cut off").waitFor();
    await page.getByRole("link", { name: "Continue the interview" }).click();
    await page.getByRole("button", { name: "Continue the interview" }).click();
    await page.getByText("You mentioned Marguerite").waitFor();
    await answer(page);
    await page.waitForFunction(() => !document.body.innerText.includes("thinking about"));
    assert.equal((await db.query("select count(*)::int as n from turns where interview_id = $1 and answered_at is not null", [id])).rows[0].n, 2);
  });

  await check("Back asks before leaving, and Setup offers the way back", async () => {
    const { page } = await person("rae@test.dev", { phone: true });
    const id = await begin(page);
    await yourTurn(page);
    await page.evaluate(() => history.back());
    await page.getByText("End the interview?").waitFor();
    await page.getByRole("button", { name: "Keep going" }).click();
    await answer(page);
    await page.getByText("You mentioned Marguerite").waitFor();
    assert.ok(page.url().endsWith(`/interview/${id}`), "still in the interview");
    page.on("dialog", (d) => void d.accept());
    for (const p of ["/setup", "/history"]) {
      await page.goto(p);
      await page.getByText("You have an unfinished interview").waitFor();
      await noSideScroll(page);
    }
    await shot(page, "unfinished");
    await page.getByRole("link", { name: "Continue it" }).click();
    await page.getByRole("button", { name: "Continue the interview" }).click();
    await page.getByText("You mentioned Marguerite").waitFor();
  });

  await check("a comment typed while the score saves is kept", async () => {
    const { page } = await person("quinn@test.dev");
    await begin(page);
    await yourTurn(page);
    await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "End interview" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "End interview" }).click();
    await page.getByRole("heading", { name: "Top 3 things to fix" }).waitFor();
    await page.route("**/rating", async (x) => (await new Promise((ok) => setTimeout(ok, 1500)), x.continue()));
    await page.getByRole("button", { name: "4", exact: true }).click();
    await page.getByLabel("Anything to add?").fill("Very helpful");
    await page.waitForTimeout(2200);
    await page.getByRole("button", { name: "Save comment" }).click();
    await page.getByText("Saved. Thank you.").waitFor();
    await page.reload();
    assert.equal(await page.getByLabel("Anything to add?").inputValue(), "Very helpful");
  });

  await check("the health check passes and gives nothing away", async () => {
    const r = await fetch(`${SITE}/api/health`);
    assert.equal(r.status, 200, serverLog.slice(-400));
    assert.equal(await r.text(), '{"ok":true}');
  });

  await check("erasing on delete destroys the recordings for everyone, and keeps the rest", async () => {
    const { page, id: user } = await person("uma@test.dev", { phone: true });
    const sounds = () => readdirSync(`${tmp}/disk/recordings/${user}`, { recursive: true }).filter((f) => /\.\w+$/.test(String(f))).length;
    const finish = async () => {
      const id = await begin(page);
      await yourTurn(page);
      await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "End interview" }).click();
      await page.getByRole("dialog").getByRole("button", { name: "End interview" }).click();
      await page.getByRole("heading", { name: "Top 3 things to fix" }).waitFor();
      return id;
    };
    const kept = await finish();
    const erased = await finish();
    assert.equal(sounds(), 2);
    const turnOf = async (id: string) => (await db.query("select id, transcript, audio_path from turns where interview_id = $1 and answered_at is not null", [id])).rows[0];
    const del = async (id: string, erase: boolean) => {
      await page.goto(`/interviews/${id}`);
      await page.getByRole("button", { name: "Delete this interview" }).click();
      if (erase) {
        await page.getByRole("checkbox").check();
        await page.screenshot({ path: `${shots}/erase.png` });
      }
      await page.getByRole("dialog").getByRole("button", { name: erase ? "Delete and erase" : "Delete", exact: true }).click();
      await page.waitForURL("**/history");
    };
    await del(kept, false);
    assert.equal(sounds(), 2, "a plain delete keeps the team's copy");
    await del(erased, true);
    assert.equal(sounds(), 1, "erasing removes the file");
    const t = await turnOf(erased);
    assert.ok(t.transcript && !t.audio_path);
    const prof = await person("vic@test.dev");
    await db.query("update users set email = 'prof@test.dev', google_sub = 'prof2' where id = $1", [prof.id]);
    assert.equal((await prof.page.request.get(`/api/turns/${t.id}/audio`)).status(), 404);
    assert.equal((await prof.page.request.get(`/api/turns/${(await turnOf(kept)).id}/audio`)).status(), 200);
    await prof.page.goto(`/interviews/${erased}`);
    await prof.page.getByText("recordings erased by the user").waitFor();
    assert.equal(await prof.page.getByRole("button", { name: "Play recording" }).count(), 0);
  });

  await check("a silent connection loss is noticed by the server", async () => {
    const { page, id } = await person("lee@test.dev");
    await db.query("insert into interviews (id, user_id, length, last_seen_at) values ($1, $2, 3, now() - interval '3 minutes')", [randomUUID(), id]);
    await page.goto("/history");
    await page.getByText("Ended early").waitFor();
  });

  await check("the second report says how the first one's fix went", async () => {
    const { page } = await person("sam@test.dev");
    const short = async (role = "") => {
      await begin(page, role);
      await yourTurn(page);
      await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "End interview" }).click();
      await page.getByRole("dialog").getByRole("button", { name: "End interview" }).click();
      await page.getByRole("heading", { name: "Top 3 things to fix" }).waitFor();
    };
    await short("Nurse");
    assert.equal(await page.getByRole("heading", { name: "Since last time" }).count(), 0, "nothing to compare a first report with");
    await page.getByRole("link", { name: "Practice again" }).click();
    await page.getByText("Work on this from last time:").waitFor();
    assert.equal(await page.getByLabel("Target role").inputValue(), "Nurse");
    await shot(page, "setup-again");
    await short();
    await page.getByRole("heading", { name: "Since last time" }).waitFor();
    await page.getByText("Partly", { exact: true }).waitFor();
    await page.getByText(/Complete stories: 0 of 1, and 0 of 1 last time/).waitFor();
    await shot(page, "since");
    await page.goto("/history");
    await page.getByText("0 of 1 in your first report").waitFor();
    await shot(page, "history-progress");
    await page.setViewportSize({ width: 375, height: 812 });
    await noSideScroll(page);
    await shot(page, "history-phone");
  });

  await check("a failed report offers Retry", async () => {
    const { page } = await person("mia@test.dev");
    await begin(page);
    await yourTurn(page);
    await page.waitForTimeout(1200);
    control.fail.overall = 2;
    await page.getByRole("button", { name: "End interview" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "End interview" }).click();
    await page.getByText("We couldn't write your report").waitFor();
    await page.getByRole("button", { name: "Retry" }).click();
    await page.getByRole("heading", { name: "Top 3 things to fix" }).waitFor();
  });

  await check("no voice and no captions: the interview still works", async () => {
    const { page } = await person("ned@test.dev");
    control.captionsUp = false;
    control.fail.speak = 2;
    await begin(page);
    await yourTurn(page);
    await page.getByText("voice isn't available").or(page.getByText("voice isn’t available")).waitFor();
    await page.getByText("Live transcript isn't available").waitFor();
    await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Done answering" }).click();
    await page.getByText("You mentioned Marguerite").waitFor();
  });

  await check("bad input and cross-site requests are refused", async () => {
    const { page } = await person("oli@test.dev");
    const post = (data: unknown, headers = {}) => page.request.post("/api/interviews", { data: data as any, headers });
    assert.equal((await post({ length: 4 })).status(), 400);
    assert.equal((await post({ length: 3, role: "x".repeat(81) })).status(), 400);
    assert.equal((await post({ length: 3 }, { origin: "https://evil.example" })).status(), 403);
    assert.equal((await post({ length: 3 }, { origin: "null" })).status(), 403);
    assert.equal((await page.goto("/interviews/not-an-id"))!.status(), 404);
    assert.equal((await page.goto("/nowhere"))!.status(), 404);
    await page.goto("/signin?next=//evil.example");
    assert.equal(page.url(), `${SITE}/setup`);
  });

  await check("every page fits a phone, and a phone can do an interview", async () => {
    const { page } = await person("pat@test.dev", { phone: true });
    for (const p of ["/", "/example", "/guide", "/privacy", "/setup", "/history"]) {
      await page.goto(p);
      await noSideScroll(page);
      await shot(page, `phone${p.replace("/", "-")}`);
    }
    await begin(page, "Nurse");
    await yourTurn(page);
    await noSideScroll(page);
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${shots}/phone-interview.png` });
    await page.getByRole("button", { name: "End interview" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "End interview" }).click();
    await page.getByRole("heading", { name: "Top 3 things to fix" }).waitFor();
    await noSideScroll(page);
    await shot(page, "phone-report");
    await page.goto("/history");
    await noSideScroll(page);
    await shot(page, "phone-history");
    await db.query("update interviews set target_role = $1 where target_role = 'Nurse'", ["W".repeat(80)]);
    await page.reload();
    await noSideScroll(page);
    const t = await person("prof@test.dev", { phone: true });
    await t.page.goto("/team");
    await noSideScroll(t.page);
    await shot(t.page, "phone-team");
  });

  if (!process.env.ONLY) {
    const page = await (await browser.newContext({ baseURL: SITE, viewport: { width: 1200, height: 850 } })).newPage();
    for (const p of ["/", "/example", "/signin"]) (await page.goto(p), await shot(page, `desktop${p.replace("/", "-")}`));
  }
  console.log(`\n${passed} passed, ${failed} failed`);
  if (problems.length) console.log("Browser errors:\n" + [...new Set(problems)].join("\n"));
} finally {
  if (failed) console.log(serverLog.split("\n").slice(-40).join("\n"));
  await browser.close();
  await db.end().catch(() => {});
  site.kill();
  stopFakes();
  postgres.kill("SIGINT");
  setTimeout(() => (rmSync(tmp, { recursive: true, force: true }), process.exit(failed || problems.length ? 1 : 0)), 1500);
}
