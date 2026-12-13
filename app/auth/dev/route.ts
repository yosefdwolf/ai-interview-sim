import { NextResponse } from "next/server";
import { safeNext, signIn } from "@/lib/auth";
import { origin } from "@/lib/google";

/** Local sign-in without Google, for `npm run dev` and the tests. A production build always answers 404. */
export async function GET(req: Request) {
  if (process.env.NODE_ENV === "production") return new Response("Not found", { status: 404 });
  const q = new URL(req.url).searchParams;
  const email = q.get("email") || "local@example.com";
  await signIn({ sub: `dev:${email}`, email, name: q.get("name") || "Local User" });
  return NextResponse.redirect(`${origin(req)}${safeNext(q.get("next"))}`);
}
