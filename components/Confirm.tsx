"use client";
import { useEffect, useRef } from "react";

export function Confirm(p: { open: boolean; title: string; children: React.ReactNode; yes: string; no: string; danger?: boolean; busy?: boolean; onYes(): void; onNo(): void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const safe = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (p.open) {
      ref.current?.showModal();
      safe.current?.focus(); // so pressing Enter twice never ends or deletes anything
    }
    else ref.current?.close();
  }, [p.open]);
  return (
    <dialog ref={ref} aria-labelledby="confirm-title" onCancel={(e) => (e.preventDefault(), p.onNo())}>
      <div className="stack">
        <h2 id="confirm-title">{p.title}</h2>
        <div>{p.children}</div>
        <div className="row">
          <button className={`btn ${p.danger ? "danger" : ""}`} onClick={p.onYes} disabled={p.busy}>
            {p.yes}
          </button>
          <button ref={safe} className="btn quiet" onClick={p.onNo} disabled={p.busy}>
            {p.no}
          </button>
        </div>
      </div>
    </dialog>
  );
}
