import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { SignJWT } from "jose";
import { safeNext, secret } from "@/lib/auth";
import { FLOW, origin } from "@/lib/google";

export async function GET(req: Request) {
  const base = origin(req);
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET)
    return NextResponse.redirect(`${base}/signin?error=setup`);
  const rand = () => randomBytes(32).toString("base64url");
  const [state, nonce, verifier] = [rand(), rand(), rand()];
  const next = safeNext(new URL(req.url).searchParams.get("next"));
  const flow = await new SignJWT({ state, nonce, verifier, next })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("10m")
    .sign(secret());
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: `${base}/auth/callback`,
    response_type: "code",
    scope: "openid email profile",
    state,
    nonce,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  const res = NextResponse.redirect(url);
  res.cookies.set(FLOW, flow, { httpOnly: true, sameSite: "lax", secure: base.startsWith("https"), path: "/auth", maxAge: 600 });
  return res;
}
