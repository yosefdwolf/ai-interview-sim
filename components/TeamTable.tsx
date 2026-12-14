"use client";
import Link from "next/link";
import { useState } from "react";
import { lengthName, plural, STATUS } from "@/lib/format";
import type { teamList } from "@/lib/interviews";
import { When } from "./When";

export function TeamTable({ rows }: { rows: Awaited<ReturnType<typeof teamList>> }) {
  const [find, setFind] = useState("");
  const [status, setStatus] = useState("all");
  const q = find.trim().toLowerCase();
  const shown = rows.filter(
    (r) => (status === "all" || (status === "deleted" ? r.deleted : r.status === status)) && `${r.name} ${r.email} ${r.role ?? ""}`.toLowerCase().includes(q),
  );
  return (
    <>
      <div className="filters">
        <input type="search" aria-label="Find by person or role" placeholder="Find by person or role" value={find} onChange={(e) => setFind(e.target.value)} />
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">All statuses</option>
          {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          <option value="deleted">Deleted by user</option>
        </select>
      </div>
      <p className="small soft" role="status" style={{ marginTop: 12 }}>{plural(shown.length, "interview")}</p>
      <table className="list" style={{ marginTop: 8 }}>
        <thead><tr><th>User</th><th>Date</th><th>Role</th><th>Status</th><th>Rating</th><th>AI cost</th><th><span className="sr">Open</span></th></tr></thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.id}>
              <td>{r.name}<br /><span className="small soft" style={{ fontWeight: 400 }}>{r.email}</span></td>
              <td><When iso={r.startedAt} /></td>
              <td className="wordy">{r.role ?? <span className="soft">None</span>}, {lengthName(r.length).toLowerCase()}</td>
              <td>
                {STATUS[r.status]}{r.deleted && <b>, deleted by user</b>}
                {r.status === "failed" && <><br /><span className="small soft">{r.endReason}</span></>}
              </td>
              <td className="num" data-l="Rating">{r.rating ?? "–"}</td>
              <td className="num" data-l="AI cost">${r.cost.toFixed(2)}</td>
              <td><Link className="btn quiet slim" href={`/interviews/${r.id}`}>Open</Link></td>
            </tr>
          ))}
        </tbody>
      </table>
      {!shown.length && <p className="notice" style={{ marginTop: 16 }}>{rows.length ? "No interviews match. Try a different search or status." : "No interviews yet."}</p>}
    </>
  );
}
