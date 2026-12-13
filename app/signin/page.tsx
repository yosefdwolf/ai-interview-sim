import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { GoogleButton } from "@/components/GoogleButton";
import { Shell } from "@/components/Shell";
import { currentUser, safeNext } from "@/lib/auth";

export const metadata: Metadata = { title: "Sign in" };

const ERRORS: Record<string, string> = {
  cancelled: "You cancelled the Google sign-in. Try again when you're ready.",
  expired: "That sign-in took too long or was opened in another tab. Please try again.",
  google: "Google sign-in didn't go through. Please try again.",
  signed_out: "You've been signed out. Sign in again to continue.",
  setup: "Google sign-in isn't set up on this copy of the site yet.",
};

export default async function SignIn({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  const user = await currentUser();
  if (user) redirect(safeNext(next));
  return (
    <Shell user={null}>
      <div className="wrap narrow stack" style={{ "--gap": "20px" } as React.CSSProperties}>
        <h1>Sign in to practice</h1>
        {error && <p className="notice bad" role="alert">{ERRORS[error] ?? ERRORS.google}</p>}
        <p className="soft">Your account keeps your recordings and reports together so you can come back to them.</p>
        <GoogleButton next={safeNext(next)} />
        <p className="small soft">No password and no invitation needed. We receive your name and email address, nothing else from your Google account.</p>
      </div>
    </Shell>
  );
}
