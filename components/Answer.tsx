"use client";
import { useEffect, useRef, useState } from "react";
import { clock } from "@/lib/format";
import { LIMITS, type Range } from "@/lib/measures";
import type { AnsweredTurn, AnswerReport } from "@/lib/report-types";
import { Ribbon, RibbonKey } from "./Ribbon";

const inside = (i: number, r?: Range | null) => !!r && i >= r[0] && i <= r[1];

/** One answer: the coach's note, the measures, the ribbon, and the marked-up transcript with its recording. */
export function Answer({ turn, number, review, audio }: { turn: AnsweredTurn; number: number; review: AnswerReport | null; audio: boolean }) {
  const el = useRef<HTMLAudioElement>(null);
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [problem, setProblem] = useState(false);
  const m = review?.measures;

  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setAt(el.current?.currentTime ?? 0), 100);
    return () => clearInterval(t);
  }, [playing]);

  async function playFrom(seconds?: number) {
    const a = el.current;
    if (!a) return;
    setProblem(false);
    document.querySelectorAll("audio").forEach((x) => x !== a && x.pause());
    try {
      if (!a.src) a.src = `/api/turns/${turn.id}/audio`;
      if (seconds !== undefined) {
        if (a.readyState < 1) await new Promise((ok, no) => ((a.onloadedmetadata = ok), (a.onerror = no), a.load()));
        a.currentTime = seconds;
      }
      await a.play();
    } catch (e) {
      if ((e as Error).name !== "AbortError") setProblem(true);
    }
  }

  const fillers = review?.fillers ?? [];
  const shortFollowUp = turn.kind === "followup" && m?.lengthFlag === "short" && review?.verdict !== "needs work";
  const seek = audio ? (s: number) => void playFrom(s) : undefined;
  return (
    <article className={`answer stack ${turn.kind === "followup" ? "follow" : ""}`} id={`answer-${number}`} aria-labelledby={`answer-${number}-title`}>
      <div>
        <div className="row between">
          <h3 id={`answer-${number}-title`}>
            Answer {number}
            <span className="soft" style={{ fontWeight: 400 }}>
              {turn.kind === "followup" ? ` · follow-up to question ${turn.questionIndex + 1}` : ` · question ${turn.questionIndex + 1}`}
            </span>
          </h3>
          {review && <span className={`verdict ${review.verdict.split(" ")[0]}`}>{review.verdict[0].toUpperCase() + review.verdict.slice(1)}</span>}
        </div>
        <p className="soft" style={{ marginTop: 6 }}>{turn.prompt}</p>
      </div>

      {review && (
        <>
          <p>{review.note}</p>
          <blockquote>&ldquo;{review.quote}&rdquo;</blockquote>
          {review.star && (
            <ul className="star" aria-label="Parts of a complete story">
              {(["situation", "task", "action", "result"] as const).map((k) => (
                <li key={k} className={review.star![k] ? "" : "no"}>
                  <span aria-hidden="true">{review.star![k] ? "✓ " : "✗ "}</span>
                  {k[0].toUpperCase() + k.slice(1)}
                  <span className="sr">{review.star![k] ? " included" : " missing"}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {m && (
        <dl className="measures">
          <div>
            <dt>Filler words</dt>
            <dd className={m.fillersFlagged ? "flag" : ""}>
              {m.fillerCount}
              <small>{m.fillersPerMinute} a minute{m.fillersFlagged ? ", aim for under 5" : ""}</small>
            </dd>
          </div>
          <div>
            <dt>Answer length</dt>
            <dd className={m.lengthFlag && !shortFollowUp ? "flag" : ""}>
              {clock(m.answerMs)}
              <small>{shortFollowUp ? "Fine for a follow-up" : m.lengthFlag === "short" ? "Under 30 seconds" : m.lengthFlag === "long" ? "Over 2 minutes" : "Good length"}</small>
            </dd>
          </div>
          <div>
            <dt>Rambling or repeating</dt>
            <dd className={review!.rambling.flagged ? "flag" : ""}>
              {review!.rambling.flagged ? "Yes" : "No"}
              <small>{review!.rambling.flagged ? "See below" : "Stayed on point"}</small>
            </dd>
          </div>
          <div>
            <dt>Time to start</dt>
            <dd className={m.startFlagged ? "flag" : ""}>
              {Math.round(m.timeToStartMs / 1000)} sec
              <small>{m.startFlagged ? "Over 10 seconds" : "Fine"}</small>
            </dd>
          </div>
          <div>
            <dt>Pauses and pace</dt>
            <dd>
              {m.pauses.length}
              <small>over 3 sec, {m.wordsPerMinute} words a minute{m.wordsPerMinute > LIMITS.fastWordsPerMinute && ", fast"}</small>
            </dd>
          </div>
        </dl>
      )}
      {review?.rambling.flagged && (
        <p className="notice bad">
          <b>Where it rambled.</b> {review.rambling.why}
          {review.rambling.quote && <> <span className="serif">&ldquo;{review.rambling.quote}&rdquo;</span></>}
        </p>
      )}

      <div className="stack" style={{ "--gap": "8px" } as React.CSSProperties}>
        {audio && (
          <div className="row noprint">
            <button className="btn quiet slim" onClick={() => (playing ? el.current?.pause() : playFrom())}>
              {playing ? "Pause" : "Play recording"}
            </button>
            <span className="time soft small">{clock(at * 1000)} / {clock(turn.audioMs)}</span>
            {problem && <span role="alert" className="small" style={{ color: "var(--flag)" }}>The recording wouldn&rsquo;t play. Try again in a moment.</span>}
            <audio ref={el} preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => (setPlaying(false), setAt(0))} />
          </div>
        )}
        <Ribbon words={turn.words} audioMs={turn.audioMs} fillers={fillers} pauses={m?.pauses ?? []} rambling={review?.rambling.range} at={at} onSeek={seek} />
        <RibbonKey rambling={!!review?.rambling.range} />
      </div>

      <details className="more" open={number === 1}>
        <summary>Transcript</summary>
        <p className="script" onClick={(e) => {
          const i = (e.target as HTMLElement).closest<HTMLElement>("[data-w]")?.dataset.w;
          if (i !== undefined) seek?.(turn.words[Number(i)].s);
        }}>
          {turn.words.map((w, i) => {
            const pause = m?.pauses.find(([, end]) => end === w.s);
            const cls = [inside(i, review?.quoteRange) && "q", inside(i, review?.rambling.range) && "ram", playing && at >= w.s && at < w.e && "now"].filter(Boolean).join(" ");
            const Tag = fillers.some((f) => inside(i, f)) ? "mark" : "span";
            return (
              <span key={i}>
                {pause && <span className="gap">[{Math.round(pause[1] - pause[0])} sec pause] </span>}
                <Tag className={cls || undefined} {...(audio ? { "data-w": i } : {})}>{w.t}</Tag>{" "}
              </span>
            );
          })}
        </p>
        <p className="small soft" style={{ marginTop: 8 }}>
          {review && "Highlighted: filler words. Underlined: the quote above. "}
          {audio && "Click a word to hear it."}
        </p>
      </details>
    </article>
  );
}
