import type { Metadata } from "next";
import Link from "next/link";
import { SetupForm } from "@/components/SetupForm";
import { Shell } from "@/components/Shell";
import { Unfinished } from "@/components/Unfinished";
import { When } from "@/components/When";
import { requireUser } from "@/lib/auth";
import { allowance, unfinished, workOn } from "@/lib/interviews";

export const metadata: Metadata = { title: "New interview" };

export default async function Setup() {
  const user = await requireUser("/setup");
  const [left, open, last] = await Promise.all([allowance(user), unfinished(user), workOn(user)]);
  return (
    <Shell user={user}>
      <div className="wrap">
        <h1>New interview</h1>
        <p className="soft" style={{ marginTop: 8 }}>A behavioral interview: questions about things you&rsquo;ve done, {user.isGrader ? "asked out loud and answered by typing" : "answered out loud"}.</p>
        <Unfinished interview={open} />
        {!left.unlimited && left.left === 0 && (
          <p className="notice warn" style={{ marginTop: 20 }}><b>You&rsquo;ve used all 3 interviews for today.</b> You can start again <When iso={left.resetsAt} style="reset" />. <Link href="/history">Look back at your reports</Link>.</p>
        )}
        {last && (
          <p className="notice" style={{ marginTop: 20 }}>
            <b>Work on this from last time:</b> {last.title}. Your next report will say how it went.
          </p>
        )}
        <SetupForm allowance={left} lastRole={last?.role ?? ""} typed={user.isGrader} />
      </div>
    </Shell>
  );
}
