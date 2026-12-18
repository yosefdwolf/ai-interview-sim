"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { call } from "@/lib/client/api";
import { Confirm } from "./Confirm";

/** Team only: writes the report again with the current prompts, in place of the one the user sees. */
export function Rewrite({ id, owner }: { id: string; owner: string }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [state, setState] = useState<"idle" | "working" | "done" | "failed">("idle");

  async function go() {
    setAsking(false);
    setState("working");
    try {
      let { status } = await call<{ status: string }>(`/api/interviews/${id}/report?again=1`, { method: "POST", timeoutMs: 160_000 });
      const began = Date.now();
      while (status === "generating" && Date.now() - began < 160_000) {
        await new Promise((r) => setTimeout(r, 2500));
        status = (await call<{ status: string }>(`/api/interviews/${id}/report`)).status;
      }
      if (status !== "ready") throw new Error();
      setState("done");
      router.refresh();
    } catch {
      setState("failed");
    }
  }

  return (
    <div className="row">
      <button className="btn quiet slim" onClick={() => setAsking(true)} disabled={state === "working"}>
        {state === "working" ? "Writing the report again…" : "Write the report again"}
      </button>
      <span className="small soft" role="status">
        {state === "done" ? "Done. This is the new report." : state === "failed" ? "That didn't work. The old report is still there." : "Uses the current prompts."}
      </span>
      <Confirm open={asking} title="Write this report again?" yes="Write it again" no="Cancel" onYes={() => void go()} onNo={() => setAsking(false)}>
        <p>The new report replaces the one {owner} sees. Their rating of the old report stays. This takes about 20 seconds and costs a few cents.</p>
      </Confirm>
    </div>
  );
}
