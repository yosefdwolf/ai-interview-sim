import type { Metadata } from "next";
import Link from "next/link";
import { SetupForm } from "@/components/SetupForm";
import { Shell } from "@/components/Shell";
import { Unfinished } from "@/components/Unfinished";
import { When } from "@/components/When";
import { requireUser } from "@/lib/auth";
import { allowance, unfinished } from "@/lib/interviews";

export const metadata: Metadata = { title: "New interview" };

export default async function Setup() {
  const user = await requireUser("/setup");
  const [left, open] = await Promise.all([allowance(user), unfinished(user)]);
  return (
    <Shell user={user}>
      <div className="wrap">
        <h1>New interview</h1>
        <p className="soft" style={{ marginTop: 8 }}>A behavioral interview: questions about things you&rsquo;ve done, answered out loud.</p>
        <Unfinished interview={open} />
        {!left.unlimited && left.left === 0 && (
          <p className="notice warn" style={{ marginTop: 20 }}><b>You&rsquo;ve used all 3 interviews for today.</b> You can start again <When iso={left.resetsAt} style="reset" />. <Link href="/history">Look back at your reports</Link>.</p>
        )}
        <SetupForm allowance={left} />
      </div>
    </Shell>
  );
}
