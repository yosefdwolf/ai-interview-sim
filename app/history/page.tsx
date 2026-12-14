import type { Metadata } from "next";
import Link from "next/link";
import { RefreshSoon } from "@/components/RefreshSoon";
import { RemoveInterview } from "@/components/RemoveInterview";
import { Shell } from "@/components/Shell";
import { Unfinished } from "@/components/Unfinished";
import { When } from "@/components/When";
import { requireUser } from "@/lib/auth";
import { clock, lengthName, STATUS } from "@/lib/format";
import { history, unfinished } from "@/lib/interviews";

export const metadata: Metadata = { title: "History" };

export default async function History() {
  const user = await requireUser("/history");
  const rows = await history(user); // marks lost interviews first, so the next line sees them
  const open = await unfinished(user);
  const scored = rows.filter((r) => r.stats);
  const [latest, first] = [scored[0]?.stats, scored.at(-1)?.stats];
  return (
    <Shell user={user}>
      {rows.some((r) => r.status === "in_progress") && <RefreshSoon />}
      <div className="wrap">
        <div className="row between">
          <h1>History</h1>
          <Link className="btn" href="/setup">New interview</Link>
        </div>
        <Unfinished interview={open} />
        {rows.length === 0 ? (
          <div className="panel stack" style={{ marginTop: 24 }}>
            <h2>Nothing here yet</h2>
            <p className="soft">After your first interview you&rsquo;ll find its transcript, recording and report here.</p>
            <p><Link href="/example">See what a report looks like</Link></p>
          </div>
        ) : (
          <>
            {scored.length > 1 && latest && first && (
              <dl className="tiles">
                <div><dt>Fillers a minute, first report</dt><dd>{first.fillersPerMinute}</dd></div>
                <div><dt>Fillers a minute, latest</dt><dd>{latest.fillersPerMinute}</dd></div>
                <div><dt>Average answer, first report</dt><dd>{clock(first.averageMs)}</dd></div>
                <div><dt>Average answer, latest</dt><dd>{clock(latest.averageMs)}</dd></div>
              </dl>
            )}
            <table className="list">
              <thead><tr><th>Date</th><th>Target role</th><th>Length</th><th>Status</th><th>Fillers a minute</th><th>Top fix</th><th><span className="sr">Actions</span></th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td><When iso={r.startedAt} /></td>
                    <td className="wordy">{r.role ?? <span className="soft">No role given</span>}</td>
                    <td>{lengthName(r.length)}</td>
                    <td>{STATUS[r.status]}</td>
                    <td className="num" data-l="Fillers a minute">{r.stats?.fillersPerMinute ?? "–"}</td>
                    <td data-l="Top fix">{r.stats?.topFix ?? <span className="soft">{r.answers ? "No report yet" : "No answers"}</span>}</td>
                    <td>
                      <Link className="btn quiet slim" href={`/interviews/${r.id}`}>Open</Link> <RemoveInterview id={r.id} label="this interview" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="small soft" style={{ marginTop: 14 }}>Deleting removes an interview from this list. The team keeps its copy, but you can choose to erase your recordings for good.</p>
          </>
        )}
      </div>
    </Shell>
  );
}
