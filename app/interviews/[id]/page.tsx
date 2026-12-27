import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/PrintButton";
import { Rating } from "@/components/Rating";
import { RemoveInterview } from "@/components/RemoveInterview";
import { Answers, Fixes, Overall, SinceLast } from "@/components/Report";
import { ReportMaker } from "@/components/ReportMaker";
import { Rewrite } from "@/components/Rewrite";
import { Shell } from "@/components/Shell";
import { When } from "@/components/When";
import { requireUser } from "@/lib/auth";
import { lengthName, plural, STATUS } from "@/lib/format";
import { isUuid, Problem } from "@/lib/http";
import { interviewDetail, interviewState } from "@/lib/interviews";

export const metadata: Metadata = { title: "Feedback report" };

const STEP: Record<string, string> = { question: "Questions", followup: "Follow-up", transcription: "Transcription", speech: "Speech", report: "Report" };

export default async function Detail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/interviews/${id}`);
  if (!isUuid(id)) notFound();
  const d = await interviewDetail(user, id).catch((e) => {
    if (e instanceof Problem) return null;
    throw e;
  });
  if (!d) notFound();
  const resumable = d.mine && !d.deletedAt && (await interviewState(user, id)).resumable;
  const n = d.turns.length;

  return (
    <Shell user={user}>
      <div className="wrap stack" style={{ maxWidth: 860, "--gap": "32px" } as React.CSSProperties}>
        <div>
          <p className="small noprint" style={{ marginBottom: 10 }}><Link href={d.mine ? "/history" : "/team"}>← {d.mine ? "History" : "Team view"}</Link></p>
          <div className="row between">
            <h1>Feedback report</h1>
            <span className="row noprint">
              {d.report && <PrintButton />}
              {d.mine && !d.deletedAt && <RemoveInterview id={id} label="this interview" then="/history" />}
            </span>
          </div>
          <p className="soft" style={{ marginTop: 8 }}>
            {d.role ?? "No target role"} · {lengthName(d.length)} · <When iso={d.startedAt} /> · {STATUS[d.status]}
            {!d.mine && ` · ${d.user.name} (${d.user.email})`}
            {d.deletedAt && " · deleted by the user"}
            {d.audioErased && " · recordings erased by the user"}
          </p>
        </div>

        {d.status === "failed" && (
          <p className="notice bad">This interview stopped because of a problem on our side: {d.endReason?.replace(/^\w/, (c) => c.toLowerCase())}. It doesn&rsquo;t count toward the daily limit.</p>
        )}
        {resumable && (
          <div className="notice warn stack">
            <p><b>This interview was cut off</b> when the page closed or the connection dropped. You can pick it up for 30 minutes{n > 0 && ", or get a report on what you said so far"}.</p>
            <Link className="btn slim" href={`/interview/${id}`}>Continue the interview</Link>
          </div>
        )}
        {d.status === "in_progress" && (
          <div className="notice warn stack">
            <p>This interview is still in progress.</p>
            {d.mine && <Link className="btn slim" href={`/interview/${id}`}>Go back to it</Link>}
          </div>
        )}

        {n === 0 && d.status !== "in_progress" && (
          <div className="notice stack">
            <p>No answers were recorded, so there&rsquo;s nothing to report on.</p>
            {d.mine && !resumable && <Link className="btn slim" href="/setup">Start a new interview</Link>}
          </div>
        )}
        {n > 0 && !d.report && d.status !== "in_progress" && (
          <ReportMaker key={d.reportStatus} id={id} auto={d.mine && !resumable} failedBefore={d.reportStatus === "failed"} />
        )}

        {d.report && (
          <>
            <Overall report={d.report} />
            <SinceLast report={d.report} />
            <Fixes report={d.report} />
          </>
        )}
        {n > 0 && <Answers turns={d.turns} report={d.report} audio={!d.audioErased && !d.typed} typed={d.typed} />}
        {d.report && d.mine && !d.deletedAt && <Rating id={id} initial={d.rating} />}
        {d.report && d.mine && (
          <div className="row noprint">
            <Link className="btn" href="/setup">Practice again</Link>
            <span className="soft">Work on the first fix: {d.report.fixes[0].title.replace(/^\w(?=[a-z])/, (c) => c.toLowerCase())}.</span>
          </div>
        )}

        {user.isStaff && (
          <section className="stack noprint" aria-labelledby="logs">
            <h2 id="logs">For the team</h2>
            {d.report && <Rewrite id={id} owner={d.mine ? "you" : d.user.name} />}
            <p>{d.rating ? <>Rated <b>{d.rating.score} of 5</b>{d.rating.comment && <>: &ldquo;{d.rating.comment}&rdquo;</>}</> : "Not rated."}</p>
            <h3>AI call log</h3>
            <p className="soft small">{plural(d.calls.length, "call")}, ${d.calls.reduce((s, c) => s + c.costUsd, 0).toFixed(3)} estimated from list prices.</p>
            <div>
              {d.calls.map((c) => (
                <details className="qa" key={c.id}>
                  <summary>
                    {STEP[c.step] ?? c.step} <span className="soft small num" style={{ fontWeight: 400 }}>{(c.latencyMs / 1000).toFixed(1)} sec · ${c.costUsd.toFixed(4)} · {c.model} · {c.promptVersion}</span>
                    {c.error && <span className="small" style={{ color: "var(--flag)" }}> · Error</span>}
                  </summary>
                  {c.error && <pre>{c.error}</pre>}
                  <b className="small">Input</b>
                  <pre>{JSON.stringify(c.input, null, 2)}</pre>
                  <b className="small">Output</b>
                  <pre>{JSON.stringify(c.output, null, 2)}</pre>
                </details>
              ))}
            </div>
          </section>
        )}
      </div>
    </Shell>
  );
}
