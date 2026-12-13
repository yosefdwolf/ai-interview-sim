"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Someone who leaves an interview for this page arrives just before the "I left" signal does. */
export function RefreshSoon() {
  const router = useRouter();
  useEffect(() => {
    const timers = [800, 4000].map((ms) => setTimeout(() => router.refresh(), ms));
    return () => timers.forEach(clearTimeout);
  }, [router]);
  return null;
}
