import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { safeNext, secret, signIn } from "@/lib/auth";
import { FLOW, origin } from "@/lib/google";

const keys = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

export async function GET(req: Request) {
  const base = origin(req);
  const q = new URL(req.url).searchParams;
  const back = (error: string) => NextResponse.redirect(`${base}/signin?error=${error}`);
  if (q.get("error")) return back(q.get("error") === "access_denied" ? "cancelled" : "google");
  const jar = await cookies();
  try {
    const { payload: flow } = await jwtVerify(jar.get(FLOW)?.value ?? "", secret(), { algorithms: ["HS256"] });
    if (!q.get("state") || flow.state !== q.get("state")) return back("expired");
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      body: new URLSearchParams({
        code: q.get("code") ?? "",
        client_id: process.env.GOOGLE_CLIENT_ID!,
        client_secret: process.env.GOOGLE_CLIENT_SECRET!,
        redirect_uri: `${base}/auth/callback`,
        grant_type: "authorization_code",
        code_verifier: String(flow.verifier),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Google token exchange returned ${res.status}`);
    const { payload: who } = await jwtVerify((await res.json()).id_token, keys, {
      issuer: ["https://accounts.google.com", "accounts.google.com"],
      audience: process.env.GOOGLE_CLIENT_ID!,
    });
    // Roles are granted by email address, so an unverified address must not get in.
    if (who.nonce !== flow.nonce || !who.sub || !who.email || who.email_verified !== true) throw new Error("Google identity not verified");
    const email = String(who.email);
    await signIn({ sub: who.sub, email, name: String(who.name ?? email.split("@")[0]) });
    jar.delete({ name: FLOW, path: "/auth" });
    return NextResponse.redirect(`${base}${safeNext(String(flow.next))}`);
  } catch (e) {
    const expired = e instanceof Error && /^ERR_J/.test((e as any).code ?? "") && !jar.get(FLOW);
    console.error("sign-in failed:", e instanceof Error ? e.message : e);
    return back(expired ? "expired" : "google");
  }
}
