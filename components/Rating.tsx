"use client";
import { useRef, useState } from "react";
import { call } from "@/lib/client/api";

export function Rating({ id, initial }: { id: string; initial: { score: number; comment: string } | null }) {
  const [score, setScore] = useState(initial?.score ?? 0);
  const [comment, setComment] = useState(initial?.comment ?? "");
  const typed = useRef(comment);
  const [state, setState] = useState<"idle" | "saving" | "saved">(initial ? "saved" : "idle");
  const [error, setError] = useState("");

  async function save(s: number) {
    setScore(s);
    setState("saving");
    setError("");
    try {
      await call(`/api/interviews/${id}/rating`, { json: { score: s, comment } });
      // Anything typed while this was saving still needs saving.
      setState(typed.current === comment ? "saved" : "idle");
    } catch (e) {
      setError((e as Error).message);
      setState("idle");
    }
  }
  return (
    <section className="panel stack noprint" aria-labelledby="rate">
      <h2 id="rate">How useful was this report?</h2>
      <div className="stars" role="group" aria-label="Score from 1, not useful, to 5, very useful">
        {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-pressed={score === n} onClick={() => void save(n)}>{n}</button>)}
      </div>
      <p className="small soft">1 is not useful, 5 is very useful.</p>
      {score > 0 && (
        <div className="field stack" style={{ "--gap": "10px" } as React.CSSProperties}>
          <label htmlFor="comment">Anything to add? <span className="soft" style={{ fontWeight: 400 }}>(optional)</span></label>
          <textarea id="comment" rows={3} maxLength={1000} value={comment} onChange={(e) => (setComment((typed.current = e.target.value)), setState("idle"))} />
          <button className="btn quiet slim" onClick={() => void save(score)} disabled={state !== "idle"}>Save comment</button>
        </div>
      )}
      <p role="status">{state === "saving" ? "Saving…" : state === "saved" ? "Saved. Thank you." : ""}</p>
      {error && <p className="notice bad" role="alert">{error}</p>}
    </section>
  );
}
