import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { GRADER, signIn } from "@/lib/auth";
import { origin } from "@/lib/google";

const digest = (s: string) => createHash("sha256").update(s).digest();

/** Signs in the class's AI reviewer, which can't use Google. The key lives only in GRADER_KEY; without one, nobody gets in. */
export async function POST(req: Request) {
  const go = (path: string) => NextResponse.redirect(`${origin(req)}${path}`, 303);
  const from = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (from && (!URL.canParse(from) || new URL(from).host !== host)) return new Response("Request blocked.", { status: 403 });
  const key = process.env.GRADER_KEY?.trim();
  const given = (await req.formData().catch(() => null))?.get("key");
  // Hashed first, so the comparison takes the same time whatever was typed.
  if (!key || typeof given !== "string" || !timingSafeEqual(digest(given.trim()), digest(key))) {
    await new Promise((r) => setTimeout(r, 500)); // makes guessing slow
    return go("/grader?error=key");
  }
  await signIn(GRADER);
  return go("/setup");
}
