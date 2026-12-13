import type { AnsweredTurn, ReportContent } from "@/lib/report-types";
import { Answer } from "./Answer";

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

export function Answers({ turns, report, audio }: { turns: AnsweredTurn[]; report: ReportContent | null; audio: boolean }) {
  return (
    <section className="stack" aria-labelledby="answers">
      <h2 id="answers">Your answers</h2>
      {turns.map((t, i) => (
        <Answer key={t.id} turn={t} number={i + 1} review={report?.answers.find((a) => a.turnId === t.id) ?? null} audio={audio} />
      ))}
    </section>
  );
}
