"use client";
import { useEffect, useState } from "react";

const STYLES: Record<string, Intl.DateTimeFormatOptions> = {
  date: { month: "short", day: "numeric", year: "numeric" },
  full: { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" },
  reset: { weekday: "long", hour: "numeric", minute: "2-digit" },
};

/** Dates in the reader's own time zone, which the server cannot know. */
export function When({ iso, style = "full" }: { iso: string; style?: keyof typeof STYLES }) {
  const [text, setText] = useState("");
  useEffect(() => setText(new Date(iso).toLocaleString("en-US", STYLES[style])), [iso, style]);
  return <time dateTime={iso}>{text || new Date(iso).toLocaleString("en-US", { ...STYLES[style], timeZone: "America/New_York" })}</time>;
}
