import type { Range, Word } from "@/lib/measures";

/** One answer drawn to scale: every word, every silence, every filler. */
export function Ribbon(p: {
  words: Word[];
  audioMs: number;
  fillers: Range[];
  pauses: [number, number][];
  rambling?: Range | null;
  at?: number;
  onSeek?: (seconds: number) => void;
}) {
  const total = Math.max(p.audioMs / 1000, p.words.at(-1)?.e ?? 1);
  const pos = (s: number, e: number) => ({ left: `${(s / total) * 100}%`, width: `${((e - s) / total) * 100}%` });
  const filler = new Set(p.fillers.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i)));
  const first = p.words[0]?.s ?? 0;
  const marks = (
    <>
      {first > 10 && <i className="p" style={pos(0, first)} />}
      {p.pauses.map(([s, e]) => <i key={s} className="p" style={pos(s, e)} />)}
      {p.words.map((w, i) => <i key={i} className={filler.has(i) ? "f" : undefined} style={pos(w.s, w.e)} />)}
      {p.rambling && <i className="r" style={pos(p.words[p.rambling[0]].s, p.words[p.rambling[1]].e)} />}
      {p.at !== undefined && p.at > 0 && <i className="h" style={{ left: `${(p.at / total) * 100}%` }} />}
    </>
  );
  if (!p.onSeek)
    return <div className="ribbon" role="img" aria-label={`Timeline: ${p.fillers.length} filler words and ${p.pauses.length} long pauses`}>{marks}</div>;
  return (
    <button
      className="ribbon"
      aria-label="Timeline of this answer. Click anywhere to play from there."
      onClick={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        p.onSeek!(e.detail === 0 ? 0 : ((e.clientX - box.left) / box.width) * total);
      }}
    >
      {marks}
    </button>
  );
}

export const RibbonKey = ({ rambling }: { rambling?: boolean }) => (
  <p className="key">
    <span>Speaking</span>
    <span className="f">Filler word</span>
    <span className="p">Long silence</span>
    {rambling && <span className="r">Rambling</span>}
  </p>
);
