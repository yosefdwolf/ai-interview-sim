import { randomUUID } from "node:crypto";
import { analyze, REPORT_VERSION } from "./ai/analyzer";
import { callAI } from "./ai/call";
import { REPORT_MODEL } from "./ai/openai";
import { LISTEN_MODEL, transcribe, type Transcription } from "./ai/deepgram";
import { followUp, planQuestions, type Exchange } from "./ai/interviewer";
import { GRADER, type User } from "./auth";
import { query, tx, type Query, type Row } from "./db";
import { GOODBYE } from "./format";
import { notFound, Problem } from "./http";
import { norm, timing, typedAnswer } from "./measures";
import { storiesIn, type AnsweredTurn, type LastTime, type ReportContent } from "./report-types";
import { eraseAudio, putAudio } from "./storage";

export const DAILY_LIMIT = 3;
const TZ = process.env.APP_TIMEZONE || "America/New_York";
/** The interview page checks in every 20 seconds. Silence this long means the tab or connection is gone. */
const LOST_AFTER = "2 minutes";
const RESUME_WITHIN = "30 minutes";

export type Status = "in_progress" | "completed" | "ended_early" | "failed";

export interface OpenTurn {
  id: string;
  kind: "question" | "followup";
  questionIndex: number;
  text: string;
}
const openTurn = (t: Row): OpenTurn => ({ id: t.id, kind: t.kind, questionIndex: t.question_index, text: t.prompt_text });

/** Interviews whose page went away become "ended early". Answers already given stay saved. */
export const sweepLost = () =>
  query(
    `update interviews set status = 'ended_early', end_reason = 'connection_lost', ended_at = last_seen_at
     where status = 'in_progress' and last_seen_at < now() - interval '${LOST_AFTER}'`,
  );

// ---------------------------------------------------------------- daily limit

export interface Allowance {
  unlimited: boolean;
  left: number;
  resetsAt: string;
}

async function allowanceWith(q: Query, user: User): Promise<Allowance> {
  const [r] = await q(
    `with d as (select date_trunc('day', now() at time zone $2) as day)
     select (select count(*) from interviews, d
             where user_id = $1 and status <> 'failed' and started_at >= d.day at time zone $2)::int as used,
            ((select day from d) + interval '1 day') at time zone $2 as resets`,
    [user.id, TZ],
  );
  return {
    unlimited: user.isStaff || user.isGrader,
    left: Math.max(0, DAILY_LIMIT - r.used),
    resetsAt: new Date(r.resets).toISOString(),
  };
}
export const allowance = (user: User) => allowanceWith(query, user);

// ---------------------------------------------------------------- the interview

export async function startInterview(user: User, role: string | null, length: 3 | 5) {
  const id = randomUUID();
  await tx(async (q) => {
    // Locking the account row makes two quick clicks, or two tabs, take turns.
    await q("select id from users where id = $1 for update", [user.id]);
    const a = await allowanceWith(q, user);
    if (!a.unlimited && a.left === 0)
      throw new Problem(429, "daily_limit", "You've used all 3 interviews for today.", { resetsAt: a.resetsAt });
    await q("insert into interviews (id, user_id, target_role, length) values ($1, $2, $3, $4)", [id, user.id, role, length]);
  });
  let questions: string[];
  try {
    questions = await planQuestions(id, role, length);
  } catch (e) {
    console.error("question planning failed:", e);
    await fail(id, "The interviewer's questions could not be prepared");
    throw new Problem(502, "ai_failed", "The AI service didn't respond, even after a second try. This doesn't count toward today's limit. Please try again in a minute.");
  }
  await tx(async (q) => {
    await q("update interviews set questions = $2::jsonb, last_seen_at = now() where id = $1", [id, JSON.stringify(questions)]);
    await ask(q, id, 0, 0, "question", `Hi, thanks for coming in. Let's get started. ${questions[0]}`);
  });
  return { id };
}

async function ask(q: Query, interviewId: string, position: number, questionIndex: number, kind: string, text: string) {
  const [t] = await q(
    `insert into turns (id, interview_id, position, question_index, kind, prompt_text)
     values ($1, $2, $3, $4, $5, $6) returning *`,
    [randomUUID(), interviewId, position, questionIndex, kind, text],
  );
  return openTurn(t);
}

const fail = (id: string, reason: string) =>
  query("update interviews set status = 'failed', end_reason = $2, ended_at = now() where id = $1", [id, reason]);

async function owned(user: User, id: string): Promise<Row> {
  const [i] = await query("select * from interviews where id = $1 and user_id = $2 and deleted_at is null", [id, user.id]);
  if (!i) throw notFound();
  return i;
}
const turnsOf = (id: string) => query("select * from turns where interview_id = $1 order by position", [id]);

/** What the interview page needs to draw itself, whether it is fresh, lost or finished. */
export async function interviewState(user: User, id: string) {
  await sweepLost();
  const i = await owned(user, id);
  const turns = await turnsOf(id);
  const open = turns.find((t) => !t.answered_at);
  return {
    id: i.id as string,
    status: i.status as Status,
    length: i.length as number,
    role: i.target_role as string | null,
    said: turns.filter((t) => t.answered_at).map((t) => saidIn(t)),
    turn: open ? openTurn(open) : null,
    resumable: i.end_reason === "connection_lost" && i.report_status === "none" && !!open && Date.now() - +new Date(i.ended_at) < 30 * 60_000,
  };
}

export async function heartbeat(user: User, id: string) {
  await query("update interviews set last_seen_at = now() where id = $1 and user_id = $2 and status = 'in_progress'", [id, user.id]);
}

export async function abandon(user: User, id: string) {
  await query(
    `update interviews set status = 'ended_early', end_reason = 'connection_lost', ended_at = now()
     where id = $1 and user_id = $2 and status = 'in_progress'`,
    [id, user.id],
  );
}

export async function resume(user: User, id: string) {
  const [i] = await query(
    `update interviews set status = 'in_progress', end_reason = null, ended_at = null, last_seen_at = now()
     where id = $1 and user_id = $2 and deleted_at is null
       and (status = 'in_progress' or (end_reason = 'connection_lost' and report_status = 'none' and ended_at > now() - interval '${RESUME_WITHIN}'))
     returning id`,
    [id, user.id],
  );
  if (!i) throw new Problem(409, "ended", "This interview has ended, so it can't be resumed.");
}

export async function endInterview(user: User, id: string) {
  await owned(user, id);
  await query(
    `update interviews set status = 'ended_early', end_reason = 'user_ended', ended_at = now()
     where id = $1 and (status = 'in_progress' or (status = 'ended_early' and end_reason = 'connection_lost'))`,
    [id],
  );
}

const BRIDGES = ["Alright, thanks. Next one.", "Okay, got it. Let's switch gears.", "Thanks, that helps. Here's another one.", "Alright. Something a little different."];

/** An answer already given, for looking back at during the interview. */
export interface Said {
  id: string;
  prompt: string;
  answer: string;
}
const saidIn = (t: Row, answer: string = t.transcript): Said => ({ id: t.id, prompt: t.prompt_text, answer });

export type AnswerResult =
  | { done: false; turn: OpenTurn; said: Said }
  | { done: true; status: Status; failed?: boolean; message?: string };

export async function submitAnswer(
  user: User,
  id: string,
  p: { turnId: string; audio: Buffer; mime: string; typed?: string; liveTranscript: string; ending: boolean; again: boolean },
): Promise<AnswerResult> {
  const interview = await owned(user, id);
  const turns = await turnsOf(id);
  const turn = turns.find((t) => t.id === p.turnId);
  if (!turn) throw notFound();

  // A retry after a dropped response: the answer is already in, so hand back what came next.
  if (turn.answered_at) {
    const open = turns.find((t) => !t.answered_at);
    if (open && interview.status === "in_progress") return { done: false, turn: openTurn(open), said: saidIn(turn) };
    if (interview.status !== "in_progress" || p.ending) {
      if (p.ending) await endInterview(user, id);
      return { done: true, status: p.ending ? "ended_early" : interview.status };
    }
    if (!p.again) throw new Problem(409, "busy", "That answer is already being saved. Give it a moment, then send it again.");
  }
  // The connection may have dropped long enough to be marked lost. The answer still counts.
  if (interview.status !== "in_progress") await resume(user, id);
  else await heartbeat(user, id);

  const mine = turns.filter((t) => t.question_index === turn.question_index);
  const followUpsAsked = mine.length - 1;
  const lastQuestion = turn.question_index === interview.length - 1;
  const nextFollowUp = (answer: string) => {
    const exchanges: Exchange[] = mine.map((t) => ({ prompt: t.prompt_text, answer: t.id === turn.id ? answer : t.transcript }));
    return followUp({ interviewId: id, turnId: turn.id, role: interview.target_role, exchanges });
  };
  const needsFollowUp = !p.ending && followUpsAsked < 2;

  // The live captions are good enough to start on the follow-up while the recording is saved and
  // transcribed properly, which keeps the wait under five seconds.
  const live = p.liveTranscript.trim();
  const early = needsFollowUp && !turn.answered_at && live.split(/\s+/).length >= 8 ? nextFollowUp(live) : null;
  early?.catch(() => {}); // handled below

  /** The first time, the person still has the recording and can send it again. The second time it's over. */
  const giveUp = async (reason: string, message: string): Promise<AnswerResult> => {
    if (!p.again) throw new Problem(503, "try_again", "We lost the connection to the AI for a moment. Your answer is safe. Send it again to carry on.");
    await fail(id, reason);
    return { done: true, status: "failed", failed: true, message };
  };

  let answer: string = turn.transcript ?? "";
  // Already saved when an earlier try got this far and only the follow-up failed.
  if (!turn.answered_at) {
    const ext = p.mime.includes("mp4") ? "m4a" : p.mime.includes("ogg") ? "ogg" : p.mime.includes("wav") ? "wav" : "webm";
    const path = `${user.id}/${id}/${turn.id}.${ext}`;
    let heard: Transcription;
    if (p.typed !== undefined) heard = typedAnswer(p.typed);
    else try {
      [heard] = await Promise.all([
        callAI(
          { interviewId: id, turnId: turn.id, step: "transcription", promptVersion: "transcribe-1", model: LISTEN_MODEL, input: { audio: path, mime: p.mime, bytes: p.audio.length } },
          (signal) => transcribe(p.audio, p.mime, !!live, signal),
          { timeoutMs: 15_000 },
        ),
        putAudio(path, p.audio).catch(() => putAudio(path, p.audio)),
      ]);
    } catch (e) {
      console.error("saving an answer failed:", e);
      await early?.catch(() => {});
      return giveUp("An answer could not be transcribed or saved", "We couldn't process your last answer, even after several tries.");
    }

    const [gone] = await query("select 1 from interviews where id = $1 and audio_erased_at is not null", [id]);
    if (gone) {
      await eraseAudio(`${user.id}/${id}`);
      throw notFound();
    }

    if (!heard.words.some((w) => !["um", "uh", ""].includes(norm(w.t)))) {
      if (!p.ending) throw new Problem(422, "empty_answer", p.typed === undefined ? "We didn't catch any words in that answer. Please say it again." : "That answer has no words in it. Please type it again.");
      await endInterview(user, id);
      return { done: true, status: "ended_early" };
    }

    const t = timing(heard.words, heard.audioMs);
    // Guarded by answered_at, so two copies of the same request cannot both save.
    const saved = await query(
      `update turns set transcript = $2, words = $3::jsonb, audio_path = $4, audio_mime = $5, audio_ms = $6,
         time_to_start_ms = $7, answer_ms = $8, answered_at = now()
       where id = $1 and answered_at is null returning id`,
      [turn.id, heard.transcript, JSON.stringify(heard.words), p.typed === undefined ? path : null, p.typed === undefined ? p.mime : null, heard.audioMs, t.timeToStartMs, t.answerMs],
    );
    if (!saved.length) throw new Problem(409, "busy", "That answer is already being saved. Give it a moment, then send it again.");
    answer = heard.transcript;
  }

  if (p.ending) {
    await endInterview(user, id);
    return { done: true, status: "ended_early" };
  }

  let text: string | null = null;
  if (needsFollowUp) {
    try {
      text = await (early ?? nextFollowUp(answer));
    } catch (e) {
      console.error("follow-up failed:", e);
      return giveUp("The AI interviewer stopped responding", "The AI interviewer stopped responding, even after several tries.");
    }
  }

  const said = saidIn(turn, answer);
  return tx(async (q): Promise<AnswerResult> => {
    // The user may have ended the interview from another tab while this was running.
    const [now] = await q("select status from interviews where id = $1 for update", [id]);
    if (now.status !== "in_progress") return { done: true, status: now.status };
    // Another copy of this request may have got here first.
    const [already] = await q("select * from turns where interview_id = $1 and position = $2", [id, turn.position + 1]);
    if (already) return { done: false, turn: openTurn(already), said };
    if (text) return { done: false, turn: await ask(q, id, turn.position + 1, turn.question_index, "followup", text), said };
    if (!lastQuestion) {
      const next = turn.question_index + 1;
      const line = `${BRIDGES[next % BRIDGES.length]} ${interview.questions[next]}`;
      return { done: false, turn: await ask(q, id, turn.position + 1, next, "question", line), said };
    }
    await q("update interviews set status = 'completed', end_reason = 'finished', ended_at = now() where id = $1", [id]);
    return { done: true, status: "completed" };
  });
}

// ---------------------------------------------------------------- reading

/** Owner, or staff. Everyone else gets the same answer as for an interview that does not exist. */
async function visible(user: User, id: string): Promise<Row> {
  const [i] = await query(
    `select i.*, u.name as user_name, u.email as user_email, u.google_sub from interviews i join users u on u.id = i.user_id where i.id = $1`,
    [id],
  );
  if (!i || (!user.isStaff && (i.user_id !== user.id || i.deleted_at))) throw notFound();
  return i;
}

const toAnswered = (t: Row): AnsweredTurn => ({
  id: t.id,
  position: t.position,
  questionIndex: t.question_index,
  kind: t.kind,
  prompt: t.prompt_text,
  transcript: t.transcript,
  words: t.words,
  audioMs: t.audio_ms,
});

const iso = (d: unknown) => (d ? new Date(d as string).toISOString() : null);

export async function interviewDetail(user: User, id: string) {
  await sweepLost();
  const i = await visible(user, id);
  const [turns, [report], [rating], calls] = await Promise.all([
    turnsOf(id),
    query("select * from reports where interview_id = $1", [id]),
    query("select score, comment from ratings where interview_id = $1", [id]),
    user.isStaff ? query("select * from ai_calls where interview_id = $1 order by created_at", [id]) : Promise.resolve([] as Row[]),
  ]);
  return {
    id,
    mine: i.user_id === user.id,
    user: { name: i.user_name as string, email: i.user_email as string },
    status: i.status as Status,
    endReason: i.end_reason as string | null,
    role: i.target_role as string | null,
    length: i.length as number,
    startedAt: iso(i.started_at)!,
    endedAt: iso(i.ended_at),
    deletedAt: iso(i.deleted_at),
    audioErased: !!i.audio_erased_at,
    typed: i.google_sub === GRADER.sub,
    reportStatus: i.report_status as "none" | "generating" | "ready" | "failed",
    turns: turns.filter((t) => t.answered_at).map(toAnswered),
    unanswered: turns.filter((t) => !t.answered_at).map((t) => t.prompt_text as string),
    report: (report?.content as ReportContent) ?? null,
    rating: rating ? { score: rating.score as number, comment: (rating.comment as string) ?? "" } : null,
    calls: calls.map((c) => ({
      id: c.id as string,
      step: c.step as string,
      promptVersion: c.prompt_version as string,
      model: c.model as string,
      input: c.input,
      output: c.output,
      latencyMs: c.latency_ms as number,
      costUsd: Number(c.cost_usd),
      error: c.error as string | null,
      at: iso(c.created_at)!,
    })),
  };
}
export type InterviewDetail = Awaited<ReturnType<typeof interviewDetail>>;

export async function audioFor(user: User, turnId: string) {
  const [t] = await query("select interview_id, audio_path, audio_mime from turns where id = $1", [turnId]);
  if (!t?.audio_path) throw notFound();
  await visible(user, t.interview_id);
  return { path: t.audio_path as string, mime: t.audio_mime as string };
}

/** The question being asked right now, for the voice. Only the owner of a live interview can spend on speech. */
export async function promptToSpeak(user: User, turnId: string, goodbye: boolean) {
  if (goodbye) {
    const [t] = await query(
      `select t.interview_id from turns t join interviews i on i.id = t.interview_id
       where t.id = $1 and i.user_id = $2 and i.status = 'completed' and i.ended_at > now() - interval '1 minute'`,
      [turnId, user.id],
    );
    if (!t) throw notFound();
    return { text: GOODBYE, interviewId: t.interview_id as string };
  }
  const [t] = await query(
    `select t.id, t.prompt_text, t.interview_id from turns t join interviews i on i.id = t.interview_id
     where t.id = $1 and i.user_id = $2 and i.status = 'in_progress' and t.answered_at is null`,
    [turnId, user.id],
  );
  if (!t) throw notFound();
  return { text: t.prompt_text as string, interviewId: t.interview_id as string };
}

// ---------------------------------------------------------------- report

/** The latest report still in this person's History, from before the given interview if there is one. */
async function lastReport(userId: string, before?: Row) {
  const [r] = await query(
    `select i.target_role, r.content from interviews i join reports r on r.interview_id = i.id
     where i.user_id = $1 and i.deleted_at is null and ($2::timestamptz is null or i.started_at < $2)
     order by i.started_at desc limit 1`,
    [userId, before?.started_at ?? null],
  );
  const content = r?.content as ReportContent | undefined;
  const fix = content?.fixes[0];
  if (!content || !fix) return null;
  return { role: r.target_role as string | null, last: { title: fix.title, why: fix.why, stories: storiesIn(content.answers) } satisfies LastTime };
}
/** For Setup: what to work on this time. */
export const workOn = async (user: User) => {
  const r = await lastReport(user.id);
  return r && { title: r.last.title, role: r.role };
};

/**
 * Makes the report once. A second request while one is running reports progress instead of paying twice.
 * Staff can ask for it again, after the prompts change.
 */
export async function makeReport(user: User, id: string, again = false) {
  const i = await visible(user, id);
  const redo = again && user.isStaff;
  if (i.report_status === "ready" && !redo) return { status: "ready" as const };
  if (i.status === "in_progress") throw new Problem(409, "in_progress", "Finish the interview first.");
  const turns = (await turnsOf(id)).filter((t) => t.answered_at).map(toAnswered);
  if (!turns.length) throw new Problem(422, "no_answers", "There are no answers to report on.");
  const claimed = await query(
    `update interviews set report_status = 'generating', report_started_at = now()
     where id = $1 and (report_status in ('none', 'failed') or ($2 and report_status = 'ready')
       or (report_status = 'generating' and report_started_at < now() - interval '150 seconds'))
     returning id`,
    [id, redo],
  );
  if (!claimed.length) return { status: "generating" as const };
  try {
    const content = await analyze(id, i.target_role, turns, (await lastReport(i.user_id, i))?.last);
    await tx(async (q) => {
      await q(
        `insert into reports (interview_id, prompt_version, model, content) values ($1, $2, $3, $4::jsonb)
         on conflict (interview_id) do update set prompt_version = excluded.prompt_version, model = excluded.model, content = excluded.content, created_at = now()`,
        [id, REPORT_VERSION, REPORT_MODEL, JSON.stringify(content)],
      );
      await q("update interviews set report_status = 'ready' where id = $1", [id]);
    });
    return { status: "ready" as const };
  } catch (e) {
    console.error("report failed:", e);
    await query("update interviews set report_status = 'failed' where id = $1", [id]);
    throw new Problem(502, "report_failed", "We couldn't write your report just now. Your interview is saved, so you can try again.");
  }
}

export async function rate(user: User, id: string, score: number, comment: string | null) {
  const i = await owned(user, id);
  if (i.report_status !== "ready") throw new Problem(409, "no_report", "There's no report to rate yet.");
  await query(
    `insert into ratings (interview_id, score, comment) values ($1, $2, $3)
     on conflict (interview_id) do update set score = excluded.score, comment = excluded.comment, created_at = now()`,
    [id, score, comment],
  );
}

// ---------------------------------------------------------------- history and team

/** Deleting only hides an interview from its owner. Erasing also destroys the sound files, for everyone. */
export async function removeFromHistory(user: User, id: string, erase = false) {
  await owned(user, id);
  if (erase) {
    // Marked first, so an answer still being saved knows to clean up after itself. If erasing fails,
    // the interview stays in History and the user can try again.
    await query("update interviews set audio_erased_at = now() where id = $1", [id]);
    await eraseAudio(`${user.id}/${id}`);
    await query("update turns set audio_path = null, audio_mime = null where interview_id = $1", [id]);
  }
  await query(
    `update interviews set deleted_at = now(),
       status = case when status = 'in_progress' then 'ended_early' else status end,
       ended_at = coalesce(ended_at, now())
     where id = $1`,
    [id],
  );
}

const summaryOf = (r: ReportContent | null) => {
  if (!r?.answers?.length) return null;
  const ms = r.answers.reduce((n, a) => n + a.measures.answerMs, 0);
  const fillers = r.answers.reduce((n, a) => n + a.measures.fillerCount, 0);
  return { fillersPerMinute: Math.round((fillers / Math.max(ms / 60_000, 1 / 60)) * 10) / 10, averageMs: Math.round(ms / r.answers.length), topFix: r.fixes[0]?.title ?? "", stories: storiesIn(r.answers) };
};

export async function history(user: User) {
  await sweepLost();
  const rows = await query(
    `select i.*, r.content, (select count(*) from turns t where t.interview_id = i.id and t.answered_at is not null)::int as answers
     from interviews i left join reports r on r.interview_id = i.id
     where i.user_id = $1 and i.deleted_at is null order by i.started_at desc limit 200`,
    [user.id],
  );
  return rows.map((i) => ({
    id: i.id as string,
    startedAt: iso(i.started_at)!,
    role: i.target_role as string | null,
    length: i.length as number,
    status: i.status as Status,
    answers: i.answers as number,
    stats: summaryOf(i.content),
  }));
}

/** The interview this person could still go back to, if there is one. */
export async function unfinished(user: User) {
  const [i] = await query(
    `select i.id, i.target_role from interviews i
     where i.user_id = $1 and i.deleted_at is null
       and (i.status = 'in_progress' or (i.end_reason = 'connection_lost' and i.report_status = 'none' and i.ended_at > now() - interval '${RESUME_WITHIN}'))
       and exists (select 1 from turns t where t.interview_id = i.id and t.answered_at is null)
     order by i.started_at desc limit 1`,
    [user.id],
  );
  return i ? { id: i.id as string, role: i.target_role as string | null } : null;
}

export async function teamSummary() {
  const [r] = await query(`
    select count(*)::int as started,
      count(*) filter (where status = 'completed')::int as completed,
      count(*) filter (where status = 'ended_early')::int as ended_early,
      count(*) filter (where status = 'failed')::int as failed,
      count(*) filter (where status = 'in_progress')::int as in_progress,
      (select avg(score)::float from ratings) as rating,
      (select count(*)::int from ratings) as ratings,
      (select coalesce(sum(cost_usd), 0)::float from ai_calls) as cost
    from interviews`);
  return r as { started: number; completed: number; ended_early: number; failed: number; in_progress: number; rating: number | null; ratings: number; cost: number };
}

export async function teamList() {
  await sweepLost();
  const rows = await query(`
    select i.*, u.name, u.email, r.score,
      (select coalesce(sum(cost_usd), 0)::float from ai_calls c where c.interview_id = i.id) as cost
    from interviews i join users u on u.id = i.user_id left join ratings r on r.interview_id = i.id
    order by i.started_at desc limit 1000`);
  return rows.map((i) => ({
    id: i.id as string,
    name: i.name as string,
    email: i.email as string,
    startedAt: iso(i.started_at)!,
    role: i.target_role as string | null,
    length: i.length as number,
    status: i.status as Status,
    endReason: i.end_reason as string | null,
    deleted: !!i.deleted_at,
    rating: (i.score as number) ?? null,
    cost: i.cost as number,
  }));
}
