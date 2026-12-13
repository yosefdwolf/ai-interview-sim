import type { Metadata } from "next";
import { SetupForm } from "@/components/SetupForm";
import { Shell } from "@/components/Shell";
import { requireUser } from "@/lib/auth";
import { allowance } from "@/lib/interviews";

export const metadata: Metadata = { title: "New interview" };

export default async function Setup() {
  const user = await requireUser("/setup");
  return (
    <Shell user={user}>
      <div className="wrap">
        <h1>New interview</h1>
        <p className="soft" style={{ marginTop: 8 }}>A behavioral interview: questions about things you&rsquo;ve done, answered out loud.</p>
        <SetupForm allowance={await allowance(user)} />
      </div>
    </Shell>
  );
}
