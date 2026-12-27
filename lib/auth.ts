import { randomUUID } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { query } from "./db";

export type Role = "user" | "team" | "instructor";
export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  isStaff: boolean;
  /** The class's AI reviewer: an ordinary user, except for no daily limit and typed answers. */
  isGrader: boolean;
  noticeAccepted: boolean;
}

/** Google account numbers are digits, so no Google sign-in can ever become this account. */
export const GRADER = { sub: "grader:ai", email: "ai-grader@interview.invalid", name: "AI Grader" };

export const SESSION = "session";
const DAYS = 30;

export function secret() {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 32) return new TextEncoder().encode(s);
  if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET must be at least 32 characters");
  return new TextEncoder().encode("local-development-only-secret-not-used-live");
}

/** Read on every request, so editing the list changes access without touching anyone's account. */
export function roleFor(email: string): Role {
  const has = (v?: string) =>
    (v ?? "").toLowerCase().split(/[\s,;]+/).includes(email.toLowerCase());
  if (has(process.env.INSTRUCTOR_EMAILS)) return "instructor";
  if (has(process.env.TEAM_EMAILS)) return "team";
  return "user";
}

export async function signIn(p: { sub: string; email: string; name: string }) {
  const [u] = await query(
    `insert into users (id, google_sub, email, name) values ($1, $2, $3, $4)
     on conflict (google_sub) do update set email = excluded.email, name = excluded.name
     returning id`,
    [randomUUID(), p.sub, p.email, p.name],
  );
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(u.id)
    .setIssuedAt()
    .setExpirationTime(`${DAYS}d`)
    .sign(secret());
  (await cookies()).set(SESSION, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: DAYS * 86400,
  });
}

export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(SESSION)?.value;
  if (!token) return null;
  const id = await jwtVerify(token, secret(), { algorithms: ["HS256"] })
    .then((r) => r.payload.sub)
    .catch(() => undefined);
  if (!id) return null;
  const [u] = await query("select id, google_sub, email, name, notice_accepted_at from users where id = $1", [id]);
  if (!u) return null;
  const isGrader = u.google_sub === GRADER.sub;
  const role = isGrader ? "user" : roleFor(u.email);
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role,
    isStaff: role !== "user",
    isGrader,
    noticeAccepted: !!u.notice_accepted_at,
  };
}

/** For pages: signed in and notice accepted, or sent to the page that fixes it. */
export async function requireUser(here: string): Promise<User> {
  const user = await currentUser();
  if (!user) redirect(`/signin?next=${encodeURIComponent(here)}`);
  if (!user.noticeAccepted) redirect(`/notice?next=${encodeURIComponent(here)}`);
  return user;
}

/** Only same-site paths survive, so a crafted link cannot bounce someone off the site after sign-in. */
export function safeNext(next: string | null | undefined) {
  return next && /^\/(?![/\\])[^\s\\]*$/.test(next) && !next.startsWith("/auth") ? next : "/setup";
}
