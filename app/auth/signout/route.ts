import { NextResponse } from "next/server";
import { SESSION } from "@/lib/auth";
import { origin } from "@/lib/google";

/** POST only, so a link or image on another site cannot sign anyone out. */
export function POST(req: Request) {
  const res = NextResponse.redirect(`${origin(req)}/`, 303);
  res.cookies.delete(SESSION);
  return res;
}
