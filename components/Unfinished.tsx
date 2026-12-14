import Link from "next/link";

export function Unfinished({ interview }: { interview: { id: string; role: string | null } | null }) {
  if (!interview) return null;
  return (
    <div className="notice warn row between" style={{ marginTop: 20 }}>
      <span className="wordy"><b>You have an unfinished interview{interview.role && ` for ${interview.role}`}.</b> You can pick it up within 30 minutes of leaving.</span>
      <Link className="btn slim" href={`/interview/${interview.id}`}>Continue it</Link>
    </div>
  );
}
