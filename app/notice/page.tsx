import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AcceptNotice } from "@/components/AcceptNotice";
import { Shell } from "@/components/Shell";
import { currentUser, safeNext } from "@/lib/auth";

export const metadata: Metadata = { title: "Before you start" };

export default async function Notice({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  const user = await currentUser();
  if (!user) redirect(`/signin?next=${encodeURIComponent(next)}`);
  if (user.noticeAccepted) redirect(next);
  return (
    <Shell user={user}>
      <div className="wrap narrow stack" style={{ "--gap": "20px" } as React.CSSProperties}>
        <h1>Before you start</h1>
        <p>This is a class project, and your recordings are part of how it gets better. Please read this first.</p>
        <ul className="panel stack" style={{ paddingLeft: 42 }}>
          <li><b>Your voice and transcript are recorded and saved.</b></li>
          <li><b>The team and the instructor can read and hear them</b> to improve the product.</li>
          <li><b>Deleting an interview only removes it from your History.</b> The team keeps its copy, unless you choose to erase your recordings too.</li>
        </ul>
        <p className="soft">So leave out anything you wouldn&rsquo;t want them to hear, such as other people&rsquo;s private details.</p>
        <AcceptNotice next={next} />
        <p className="small soft">Not comfortable with this? Use Sign out at the top. Nothing has been recorded.</p>
      </div>
    </Shell>
  );
}
