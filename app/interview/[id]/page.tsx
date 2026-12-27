import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { InterviewRoom } from "@/components/InterviewRoom";
import { requireUser } from "@/lib/auth";
import { isUuid } from "@/lib/http";
import { interviewState } from "@/lib/interviews";

export const metadata: Metadata = { title: "Interview" };

export default async function Interview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/interview/${id}`);
  if (!isUuid(id)) notFound();
  const state = await interviewState(user, id).catch(() => null);
  if (!state) notFound();
  if (!state.turn || (state.status !== "in_progress" && !state.resumable)) redirect(`/interviews/${id}`);
  return <InterviewRoom initial={state} typed={user.isGrader} />;
}
