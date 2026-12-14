import { NextResponse } from "next/server";
import { currentUser, type User } from "./auth";

/** An error whose message is written for the person using the site. */
export class Problem extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public extra: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export const notFound = () => new Problem(404, "not_found", "We couldn't find that interview.");

export const isUuid = (s: unknown): s is string =>
  typeof s === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s);

type Ctx = { params: Promise<Record<string, string>> };

/** Wraps every signed-in API route: auth, same-origin check for writes, and one error format. */
export function api(fn: (req: Request, user: User, params: Record<string, string>) => Promise<unknown>, opts = { staff: false }) {
  return async (req: Request, ctx: Ctx) => {
    try {
      const user = await currentUser();
      if (!user) throw new Problem(401, "signed_out", "You've been signed out. Sign in again to continue.");
      if (!user.noticeAccepted && !new URL(req.url).pathname.startsWith("/api/notice"))
        throw new Problem(403, "notice", "Accept the recording notice first.");
      if (opts.staff && !user.isStaff) throw new Problem(404, "not_found", "Not found.");
      if (req.method !== "GET") {
        const origin = req.headers.get("origin");
        const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
        if (origin && (!URL.canParse(origin) || new URL(origin).host !== host)) throw new Problem(403, "origin", "Request blocked.");
      }
      const params = (await ctx.params) ?? {}; // undefined on routes with no [id]
      if (params.id && !isUuid(params.id)) throw notFound();
      const out = await fn(req, user, params);
      return out instanceof Response ? out : NextResponse.json(out ?? { ok: true }, { headers: { "cache-control": "no-store" } });
    } catch (e) {
      if (e instanceof Problem)
        return NextResponse.json({ error: e.code, message: e.message, ...e.extra }, { status: e.status });
      console.error(new URL(req.url).pathname, e);
      return NextResponse.json(
        { error: "server", message: "Something went wrong on our side. Please try again." },
        { status: 500 },
      );
    }
  };
}

export async function jsonBody(req: Request): Promise<Record<string, unknown>> {
  const b = await req.json().catch(() => null);
  if (!b || typeof b !== "object" || Array.isArray(b)) throw new Problem(400, "bad_request", "That request wasn't valid.");
  // Postgres text cannot hold NUL characters.
  return Object.fromEntries(Object.entries(b).map(([k, v]) => [k, typeof v === "string" ? v.replaceAll("\0", "") : v]));
}
