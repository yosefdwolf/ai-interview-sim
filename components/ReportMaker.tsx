"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { call } from "@/lib/client/api";

/** Asks for the report, waits for it, and offers Retry if it can't be made. */
export function ReportMaker({ id, auto, failedBefore }: { id: string; auto: boolean; failedBefore: boolean }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "working" | "failed">(failedBefore ? "failed" : auto ? "working" : "idle");
  const [error, setError] = useState("We couldn't write your report last time. Your interview is saved, so you can try again.");
  const [seconds, setSeconds] = useState(0);
  const started = useRef(false);

  const make = useCallback(async () => {
    setState("working");
    const began = Date.now();
    const tick = setInterval(() => setSeconds(Math.round((Date.now() - began) / 1000)), 1000);
    try {
      let { status } = await call<{ status: string }>(`/api/interviews/${id}/report`, { method: "POST", timeoutMs: 160_000 });
      while (status === "generating") {
        if (Date.now() - began > 160_000) throw new Error("The report is taking too long. Please try again.");
        await new Promise((r) => setTimeout(r, 2500));
        status = (await call<{ status: string }>(`/api/interviews/${id}/report`)).status;
      }
      if (status !== "ready") throw new Error("We couldn't write your report just now. Your interview is saved, so you can try again.");
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
      setState("failed");
    } finally {
      clearInterval(tick);
    }
  }, [id, router]);

  useEffect(() => {
    if (!auto || failedBefore || started.current) return;
    started.current = true;
    void make();
  }, [auto, failedBefore, make]);

  if (state === "working")
    return (
      <div className="panel waiting" role="status">
        <span className="spin" aria-hidden="true" />
        <div>
          <h2>{seconds < 12 ? "Reading your answers" : seconds < 40 ? "Choosing the three things to fix" : "Still working on it"}</h2>
          <p className="soft" style={{ marginTop: 6 }}>{seconds < 40 ? "This usually takes under a minute. " : "This is slower than usual. "}You can leave this page: the report will be in your History.</p>
        </div>
      </div>
    );
  return (
    <div className={`notice ${state === "failed" ? "bad" : ""} stack`} role={state === "failed" ? "alert" : undefined}>
      <p>{state === "failed" ? error : "No report has been made for this interview."}</p>
      <button className="btn slim" onClick={() => void make()}>{state === "failed" ? "Retry" : "Make the report"}</button>
    </div>
  );
}
