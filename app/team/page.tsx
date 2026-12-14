import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Shell } from "@/components/Shell";
import { TeamTable } from "@/components/TeamTable";
import { requireUser } from "@/lib/auth";
import { teamList, teamSummary } from "@/lib/interviews";

export const metadata: Metadata = { title: "Team view" };

export default async function Team() {
  const user = await requireUser("/team");
  if (!user.isStaff) notFound();
  const rows = await teamList();
  const s = await teamSummary();
  return (
    <Shell user={user}>
      <div className="wrap">
        <div className="row between">
          <div>
            <h1>Team view</h1>
            <p className="soft" style={{ marginTop: 6 }}>Every user&rsquo;s interviews, including failed and deleted ones.</p>
          </div>
          <a className="btn quiet" href="/api/team/export" download>Export interviews</a>
        </div>
        <dl className="tiles">
          <div><dt>Started</dt><dd>{s.started}</dd></div>
          <div><dt>Completed</dt><dd>{s.completed}</dd></div>
          <div><dt>Ended early</dt><dd>{s.ended_early}</dd></div>
          <div><dt>Failed</dt><dd>{s.failed}</dd></div>
          {s.in_progress > 0 && <div><dt>In progress</dt><dd>{s.in_progress}</dd></div>}
          <div><dt>Report rating</dt><dd>{s.rating ? `${s.rating.toFixed(1)} of 5` : "–"}</dd></div>
          <div><dt>Average AI cost</dt><dd>{s.started ? `$${(s.cost / s.started).toFixed(2)}` : "–"}</dd></div>
        </dl>
        <TeamTable rows={rows} />
      </div>
    </Shell>
  );
}
