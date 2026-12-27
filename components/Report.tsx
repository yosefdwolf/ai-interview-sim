import { storiesIn, type AnsweredTurn, type ReportContent } from "@/lib/report-types";
import { Answer } from "./Answer";

export const GRADES = ["", "Start over", "Needs practice", "Getting there", "Nearly ready", "Ready"];

/** The grade, then the two-sentence summary and the best thing. */
export function Overall({ report }: { report: ReportContent }) {
  return (
    <div className="overall">
      {report.grade && (
        <p className="grade" aria-label={`Overall: ${report.grade} out of 5, ${GRADES[report.grade]}`}>
          <b>{report.grade}</b><span className="soft"> of 5</span>
          <span className="name">{GRADES[report.grade]}</span>
        </p>
      )}
      <div className="stack">
        <p style={{ fontSize: "1.15rem" }}>{report.summary}</p>
        <p><b>What worked:</b> {report.strength}</p>
      </div>
    </div>
  );
}

const RESULT = { yes: "You did it", partly: "Partly", "not yet": "Not yet", "no chance": "Didn't come up" };

/** How this interview went on the thing the last report said to work on. */
export function SinceLast({ report }: { report: ReportContent }) {
  const last = report.last;
  if (!last) return null;
  const now = storiesIn(report.answers);
  return (
    <section className="panel since" aria-labelledby="since">
      <div className="row between">
        <h2 id="since">Since last time</h2>
        <span className={`verdict ${last.result === "yes" ? "strong" : last.result === "not yet" ? "needs" : ""}`}>{RESULT[last.result]}</span>
      </div>
      <p style={{ marginTop: 10 }}><b>You were working on:</b> {last.title}</p>
      <p style={{ marginTop: 6 }}>{last.note}</p>
      {now.of > 0 && last.stories.of > 0 && (
        <p className="soft" style={{ marginTop: 10 }}>
          Complete stories: <b>{now.complete} of {now.of}</b>, and {last.stories.complete} of {last.stories.of} last time.
        </p>
      )}
    </section>
  );
}

export function Fixes({ report }: { report: ReportContent }) {
  return (
    <section aria-labelledby="fixes">
      <h2 id="fixes">Top 3 things to fix</h2>
      <ol className="fixes">
        {report.fixes.map((f) => (
          <li key={f.title}>
            <div>
              <h3>{f.title}</h3>
              <p style={{ marginTop: 6 }}>
                {f.why} <a href={`#answer-${f.answer}`}>See answer {f.answer}</a>
              </p>
              <p className="try"><b>Next time:</b> {f.tryThis}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function Answers({ turns, report, audio, typed }: { turns: AnsweredTurn[]; report: ReportContent | null; audio: boolean; typed?: boolean }) {
  return (
    <section className="stack" aria-labelledby="answers">
      <h2 id="answers">Your answers</h2>
      {typed && <p className="notice">These answers were typed, so there are no recordings to play. Lengths and pace are estimates, as if spoken at 150 words a minute, and time to start and pauses can&rsquo;t be measured.</p>}
      {turns.map((t, i) => (
        <Answer key={t.id} turn={t} number={i + 1} review={report?.answers.find((a) => a.turnId === t.id) ?? null} audio={audio} />
      ))}
    </section>
  );
}
