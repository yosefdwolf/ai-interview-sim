"use client";
import { useState } from "react";
import { call } from "@/lib/client/api";

export function AcceptNotice({ next }: { next: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <>
      {error && <p className="notice bad" role="alert">{error}</p>}
      <button
        className="btn"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            await call("/api/notice", { method: "POST" });
            location.href = next;
          } catch (e) {
            setError((e as Error).message);
            setBusy(false);
          }
        }}
      >
        {busy ? "Saving…" : "I accept"}
      </button>
    </>
  );
}
