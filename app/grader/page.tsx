import type { Metadata } from "next";
import { Shell } from "@/components/Shell";

export const metadata: Metadata = { title: "Reviewer sign-in", robots: { index: false } };

/** For the class's AI reviewer. Nothing links here. */
export default async function Grader({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <Shell user={null}>
      <div className="wrap narrow stack" style={{ "--gap": "20px" } as React.CSSProperties}>
        <h1>Reviewer sign-in</h1>
        <p className="soft">This signs you in to a test account with the same rights as any user. It has no daily limit, and you type your answers instead of speaking. Everyone who uses it shares one History.</p>
        {error && <p className="notice bad" role="alert" id="key-error">That class key isn&rsquo;t right. You are not signed in. Check the key and try again.</p>}
        <form action="/auth/grader" method="post" className="stack" style={{ "--gap": "16px" } as React.CSSProperties}>
          <div className="field">
            <label htmlFor="key">Class key</label>
            <input id="key" name="key" type="text" required autoComplete="off" autoCapitalize="none" spellCheck={false} aria-invalid={error ? true : undefined} aria-describedby={error ? "key-error" : undefined} />
          </div>
          <div><button className="btn">Sign in</button></div>
        </form>
      </div>
    </Shell>
  );
}
