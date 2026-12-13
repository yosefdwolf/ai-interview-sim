"use client";
import { useEffect, useRef } from "react";
import { level } from "@/lib/client/audio";

const SHAPE = [0.35, 0.6, 0.85, 0.5, 1, 0.7, 0.95, 0.55, 0.8, 1, 0.6, 0.9, 0.45, 0.75, 0.5, 0.3];

/** Bars that move with the microphone. */
export function Meter({ on }: { on: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bars = [...(ref.current?.children ?? [])] as HTMLElement[];
    const draw = (v: number) => bars.forEach((b, i) => (b.style.transform = `scaleY(${Math.max(0.07, v * SHAPE[i] * (0.75 + Math.random() * 0.25))})`));
    if (!on) return draw(0);
    const t = setInterval(() => draw(level() * 1.4 > 1 ? 1 : level() * 1.4), 90);
    return () => clearInterval(t);
  }, [on]);
  return (
    <div className={`meter ${on ? "" : "idle"}`} ref={ref} aria-hidden="true">
      {SHAPE.map((_, i) => <i key={i} />)}
    </div>
  );
}
