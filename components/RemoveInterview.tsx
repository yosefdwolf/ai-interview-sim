"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { call } from "@/lib/client/api";
import { Confirm } from "./Confirm";

export function RemoveInterview({ id, label, then }: { id: string; label: string; then?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [erase, setErase] = useState(false);
  const [error, setError] = useState("");
  return (
    <>
      <button className="linkbtn" onClick={() => (setErase(false), setError(""), setOpen(true))} aria-label={`Delete ${label}`}>Delete</button>
      <Confirm
        open={open} danger busy={busy} title="Delete from your History?" yes={busy ? "Deleting…" : erase ? "Delete and erase" : "Delete"} no="Keep it"
        onNo={() => setOpen(false)}
        onYes={async () => {
          setBusy(true);
          setError("");
          try {
            await call(`/api/interviews/${id}`, { method: "DELETE", json: { eraseAudio: erase } });
            setOpen(false);
            if (then) router.push(then);
            router.refresh();
          } catch (e) {
            setError((e as Error).message);
          }
          setBusy(false);
        }}
      >
        <p>You won&rsquo;t be able to open {label} again, and this can&rsquo;t be undone. The team and the instructor keep their copy of the recordings, transcript and report.</p>
        <label className="tickbox">
          <input type="checkbox" checked={erase} disabled={busy} onChange={(e) => setErase(e.target.checked)} />
          <span><b>Also erase my recordings for good.</b> Nobody will be able to play them, including the team. The transcript and report still stay with the team.</span>
        </label>
        {error && <p className="notice bad" role="alert">{error}</p>}
      </Confirm>
    </>
  );
}
