"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, call } from "@/lib/client/api";
import { captions, closeMic, level, micLive, openMic, record, say, unlock, unlocked, VOICE_LEVEL, type Captions, type MicProblem, type Playing, type Take } from "@/lib/client/audio";
import { clock, GOODBYE, MAX_TYPED, plural } from "@/lib/format";
import type { AnswerResult, interviewState, OpenTurn } from "@/lib/interviews";
import { Brand } from "./Brand";
import { Confirm } from "./Confirm";
import { Meter } from "./Meter";
import { MicHelp } from "./MicHelp";

type State = Awaited<ReturnType<typeof interviewState>>;
type Phase = "gate" | "speaking" | "listening" | "sending" | "unsent" | "failed" | "leaving";

const WARN_MS = 150_000;
const LIMIT_MS = 180_000;
/** Nobody has spoken for this long: ask whether they are still there. */
const QUIET_MS = 45_000;
/** Recording longer than this would be too large to upload, spoken or not. */
const TAPE_MS = 360_000;

export function InterviewRoom({ initial, typed }: { initial: State; typed: boolean }) {
  const router = useRouter();
  const [turn, setTurn] = useState<OpenTurn>(initial.turn!);
  const [said, setSaid] = useState(initial.said);
  const answered = said.length;
  const question = useRef<HTMLParagraphElement>(null);
  const [armed, setArmed] = useState(false);
  const [phase, setPhaseState] = useState<Phase>("gate");
  const [notice, setNotice] = useState("");
  const [problem, setProblem] = useState<MicProblem | null>(null);
  const [text, setText] = useState("");
  const [captionsDown, setCaptionsDown] = useState(false);
  const [showText, setShowText] = useState(true);
  const [spokenMs, setSpokenMs] = useState(0);
  const [quiet, setQuiet] = useState(false);
  const [slow, setSlow] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [voiceDown, setVoiceDown] = useState(false);
  const [bye, setBye] = useState(false);
  const [talking, setTalking] = useState(false); // typed answers only: the voice plays while they type

  const phaseRef = useRef<Phase>("gate");
  const setPhase = (p: Phase) => ((phaseRef.current = p), setPhaseState(p));
  const playing = useRef<Playing | null>(null);
  const take = useRef<Take | null>(null);
  const caps = useRef<Captions | null>(null);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  const unsent = useRef<{ /** Null when the answer was typed; the words are then in `live`. */ blob: Blob | null; live: string; ending: boolean; turnId: string; again?: boolean } | null>(null);
  const round = useRef(0); // goes up whenever the current question is replaced, so stale callbacks stop
  const liveBox = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  const path = `/api/interviews/${initial.id}`;

  const hush = useCallback(() => {
    round.current++;
    setTalking(false);
    clearInterval(timer.current);
    playing.current?.stop();
    playing.current = null;
    take.current?.cancel();
    take.current = null;
    caps.current?.close();
    caps.current = null;
  }, []);

  const finish = useCallback(() => {
    setPhase("leaving");
    hush();
    closeMic();
    router.replace(`/interviews/${initial.id}`);
  }, [hush, initial.id, router]);

  /** Every question answered: say goodbye, and start on the report while that plays. */
  const farewell = useCallback(async (turnId: string) => {
    hush();
    closeMic();
    setBye(true);
    setNotice("");
    setPhase("leaving");
    void fetch(`${path}/report`, { method: "POST", keepalive: true }).catch(() => {}); // the report page asks again
    const mine = round.current;
    const p = await say(turnId, "goodbye");
    if (mine !== round.current) return p?.stop();
    playing.current = p;
    await p?.done;
    if (mine === round.current) finish();
  }, [finish, hush, path]);

  const listen = useCallback(() => {
    if (!typed && !micLive()) {
      hush();
      setProblem("missing");
      return setPhase("gate");
    }
    const mine = ++round.current;
    setText("");
    setSpokenMs(0);
    setQuiet(false);
    setPhase("listening");
    setArmed(false); // a late click on Skip must not land on Done answering
    setTimeout(() => setArmed(true), 600);
    if (typed) return void setTimeout(() => box.current?.focus({ preventScroll: true }));
    if (document.activeElement === document.body) question.current?.focus({ preventScroll: true });
    take.current = record();
    void captions(
      initial.id,
      (t) => mine === round.current && setText(t),
      () => mine === round.current && setCaptionsDown(true),
    ).then((c) => (mine === round.current ? (caps.current = c) : c.close()));

    const began = performance.now();
    let spokeAt = 0;
    let loud = 0;
    clearInterval(timer.current);
    timer.current = setInterval(() => {
      const now = performance.now();
      if (!micLive()) {
        hush();
        setProblem("missing");
        setNotice("Your microphone disconnected. Reconnect it and start that answer again.");
        return setPhase("gate");
      }
      loud = level() > VOICE_LEVEL ? loud + 1 : Math.max(0, loud - 1);
      if (!spokeAt && loud >= 3) {
        spokeAt = now;
        setQuiet(false);
        setNotice("");
      }
      if (spokeAt) setSpokenMs(now - spokeAt);
      else if (now - began > QUIET_MS) setQuiet(true);
      if ((spokeAt && now - spokeAt >= LIMIT_MS) || now - began >= TAPE_MS) void doneRef.current(false);
    }, 100);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hush, initial.id, typed]);

  const ask = useCallback(
    async (t: OpenTurn) => {
      hush();
      setTurn(t);
      if (typed) {
        // Nothing is being recorded, so there's no need to wait for the voice.
        listen();
        const mine = round.current;
        setTalking(true);
        const p = await say(t.id);
        if (mine !== round.current) return p?.stop();
        setVoiceDown(!p);
        playing.current = p;
        await p?.done;
        if (mine === round.current) setTalking(false);
        return;
      }
      const mine = round.current;
      setText("");
      setPhase("speaking");
      const p = await say(t.id);
      if (mine !== round.current) return p?.stop();
      setVoiceDown(!p);
      playing.current = p;
      await p?.done;
      if (mine === round.current) listen();
    },
    [hush, listen, typed],
  );

  const send = useCallback(async () => {
    const u = unsent.current!;
    setPhase("sending");
    setSlow(false);
    const t = setTimeout(() => setSlow(true), 7000);
    try {
      const form = new FormData();
      if (u.blob) form.set("audio", u.blob, "answer");
      else form.set("typed", u.live);
      form.set("turnId", u.turnId);
      form.set("liveTranscript", u.live);
      if (u.ending) form.set("ending", "1");
      if (u.again) form.set("again", "1");
      const r = await call<AnswerResult>(`${path}/answers`, { form, timeoutMs: 80_000 });
      unsent.current = null;
      if (r.done) {
        if (r.failed) {
          hush();
          closeMic();
          setNotice(r.message ?? "");
          return setPhase("failed");
        }
        return r.status === "completed" ? void farewell(u.turnId) : finish();
      }
      setSaid((all) => [...all.filter((a) => a.id !== r.said.id), r.said]);
      setNotice("");
      void ask(r.turn);
    } catch (e) {
      const err = e as ApiError;
      if (err.code === "empty_answer") {
        if (u.ending) {
          await call(`${path}/end`, { method: "POST" }).catch(() => {});
          return finish();
        }
        unsent.current = null;
        setNotice(err.message);
        return listen();
      }
      u.again ||= err.code === "try_again" || err.code === "busy";
      setNotice(err.message);
      setPhase("unsent");
    } finally {
      clearTimeout(t);
    }
  }, [ask, farewell, finish, hush, listen, path]);

  const done = useCallback(
    async (ending: boolean) => {
      if (phaseRef.current !== "listening") return;
      if (typed) {
        hush();
        unsent.current = { blob: null, live: text, ending, turnId: turn.id };
        return void send();
      }
      if (!take.current) return;
      setPhase("sending");
      clearInterval(timer.current);
      const [tape, heard] = [take.current, caps.current];
      take.current = caps.current = null;
      const [blob, live] = await Promise.all([tape.stop(), heard?.finish() ?? ""]);
      unsent.current = { blob, live, ending, turnId: turn.id };
      void send();
    },
    [hush, send, text, turn.id, typed],
  );
  const doneRef = useRef(done);
  doneRef.current = done;

  /** Works before the voice has started, too: whatever arrives after this is dropped. */
  function skip() {
    if (playing.current) return playing.current.stop();
    hush();
    listen();
  }

  async function end() {
    setConfirming(false);
    if (phaseRef.current === "listening" && (!typed || text.trim())) return done(true);
    hush();
    setPhase("sending");
    try {
      await call(`${path}/end`, { method: "POST" });
      finish();
    } catch (e) {
      setNotice((e as Error).message);
      setPhase("gate");
    }
  }

  async function enter() {
    setProblem(null);
    if (typed) await unlock();
    else {
      const p = await openMic();
      if (p) return setProblem(p);
    }
    try {
      await call(`${path}/resume`, { method: "POST" });
      setNotice("");
      void ask(turn);
    } catch (e) {
      setNotice((e as Error).message);
    }
  }

  // Arriving from Setup the microphone is already open, so the interviewer can just begin.
  useEffect(() => {
    if (initial.status === "in_progress" && unlocked() && (typed || micLive())) void ask(initial.turn!);
    const beat = setInterval(() => {
      if (!["gate", "failed", "leaving"].includes(phaseRef.current)) void fetch(`${path}/heartbeat`, { method: "POST" }).catch(() => {});
    }, 20_000);
    const active = () => !["gate", "failed", "leaving"].includes(phaseRef.current);
    const warn = (e: BeforeUnloadEvent) => active() && e.preventDefault();
    const gone = () => active() && navigator.sendBeacon(`${path}/abandon`);
    addEventListener("beforeunload", warn);
    addEventListener("pagehide", gone);
    // Back would leave without a word. An extra history entry lets us ask first.
    history.pushState(null, "", location.href);
    const back = () => {
      if (!active()) return void history.back();
      history.pushState(null, "", location.href);
      setConfirming(true);
    };
    addEventListener("popstate", back);
    let lock: WakeLockSentinel | undefined;
    navigator.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => {});
    return () => {
      clearInterval(beat);
      removeEventListener("beforeunload", warn);
      removeEventListener("pagehide", gone);
      removeEventListener("popstate", back);
      gone();
      hush();
      closeMic();
      void lock?.release().catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // Braces matter: newer browsers return a promise from scrollTo, which React would call as a cleanup.
    if (liveBox.current) liveBox.current.scrollTop = liveBox.current.scrollHeight;
  }, [text]);

  const left = Math.max(0, LIMIT_MS - spokenMs);
  const status: Record<Phase, [string, string]> = {
    gate: ["", "Ready when you are"],
    speaking: ["them", "The interviewer is speaking"],
    listening: ["you", typed ? (talking ? "Your turn. You can type while the interviewer speaks" : "Your turn. Type your answer") : spokenMs ? "Your turn. We're listening" : "Your turn. Start when you're ready"],
    sending: ["wait", slow ? "Taking longer than usual. Your answer is safe, please wait" : "The interviewer is thinking about your answer"],
    unsent: ["", "Your answer hasn't been sent"],
    failed: ["", "The interview stopped"],
    leaving: ["wait", "Opening your report"],
  };

  return (
    <>
      <header className="top">
        <div className="wrap">
          <span className="brand"><Brand /></span>
          <span className="row" style={{ padding: "10px 0" }}>
            <span className="progress" aria-hidden="true">
              {Array.from({ length: initial.length }, (_, i) => <i key={i} className={i <= turn.questionIndex ? "on" : ""} />)}
            </span>
            <span className="small">
              Question {turn.questionIndex + 1} of {initial.length}
              {turn.kind === "followup" && ", follow-up"}
            </span>
          </span>
        </div>
      </header>
      <main id="main">
        <div className="wrap">
          <div className="room">
            <h1 className="sr">Interview in progress</h1>
            <div className={`who ${status[phase][0]}`} role="status">
              <span className="dot" aria-hidden="true" />
              {status[phase][1]}
            </div>

            {phase === "failed" ? (
              <div className="stack">
                <p className="notice bad" role="alert">
                  {notice} The interview is saved as failed, and it doesn&rsquo;t count toward today&rsquo;s limit.
                </p>
                <div className="row">
                  {answered > 0 && <Link className="btn" href={`/interviews/${initial.id}`}>See a report on {plural(answered, "answer")}</Link>}
                  <Link className={`btn ${answered ? "quiet" : ""}`} href="/setup">Start a new interview</Link>
                </div>
              </div>
            ) : phase === "gate" ? (
              <div className="stack">
                {notice && <p className="notice bad" role="alert">{notice}</p>}
                {problem && <MicHelp problem={problem} />}
                <p>
                  {answered
                    ? `${answered === 1 ? "The answer you've given is" : `Your ${answered} answers so far are`} saved. The interviewer will repeat the current question.`
                    : "The interviewer will ask the first question out loud. Answer when it finishes."}
                </p>
                <div className="actions">
                  <button className="btn main" onClick={enter}>{initial.status === "in_progress" && !answered ? "Begin" : "Continue the interview"}</button>
                  <button className="btn quiet" onClick={() => setConfirming(true)}>End interview</button>
                </div>
              </div>
            ) : (
              <>
                <p className="ask" aria-live="polite" ref={question} tabIndex={-1}>{bye ? GOODBYE : turn.text}</p>
                {voiceDown && phase !== "sending" && <p className="notice warn">The interviewer&rsquo;s voice isn&rsquo;t available right now. Read the question above and {typed ? "type your answer" : "answer out loud"}.</p>}
                {notice && <p className={`notice ${phase === "listening" ? "warn" : "bad"}`} role="alert">{notice}</p>}

                {typed ? (
                  <div className="field">
                    <label htmlFor="typed">Your answer</label>
                    <textarea
                      id="typed" ref={box} rows={7} maxLength={MAX_TYPED} value={text} readOnly={phase !== "listening"} onChange={(e) => setText(e.target.value)}
                      placeholder="Type what you would say out loud."
                    />
                  </div>
                ) : <div className={`stage stack ${phase === "listening" ? "on" : ""}`} style={{ "--gap": "12px" } as React.CSSProperties}>
                  <div className="row between" style={{ flexWrap: "nowrap" }}>
                    <div style={{ flex: 1, maxWidth: 220 }}><Meter on={phase === "listening"} /></div>
                    <span className="time">{phase === "listening" || phase === "sending" ? clock(spokenMs) : "0:00"} <span className="soft small">of 3:00</span></span>
                  </div>
                  {showText && (
                    <div className="live" ref={liveBox} tabIndex={0} role="region" aria-label="Live transcript">
                      {text || <span className="soft">{captionsDown ? "Live transcript isn't available right now. You're still being recorded, and the full transcript will be in your report." : phase === "listening" ? "Your words will appear here as you speak." : phase === "speaking" ? "Your turn comes when the interviewer finishes." : "…"}</span>}
                    </div>
                  )}
                  <button className="linkbtn small" style={{ marginLeft: -10 }} onClick={() => setShowText(!showText)} aria-expanded={showText}>
                    {showText ? "Hide transcript" : "Show transcript"}
                  </button>
                </div>}

                {phase === "listening" && spokenMs >= WARN_MS && (
                  <p className="notice warn" role="alert"><b>{Math.ceil(left / 1000) > 10 ? "Less than 30 seconds left." : "Almost out of time."}</b> Finish with how it turned out.</p>
                )}
                {phase === "listening" && quiet && <p className="notice warn" role="alert"><b>Still there?</b> Take all the time you need. If you have been talking, check that your microphone isn&rsquo;t muted.</p>}

                <div className="actions">
                  {phase === "speaking" ? (
                    <button className="btn quiet main" onClick={skip}>Skip to my answer</button>
                  ) : phase === "unsent" ? (
                    <button className="btn main" onClick={() => void send()}>Send my answer again</button>
                  ) : (
                    <button className="btn main" onClick={() => void done(false)} disabled={phase !== "listening" || (typed ? !text.trim() : !armed)}>Done answering</button>
                  )}
                  {phase === "listening" && !spokenMs && !(typed && text) && <button className="btn quiet" onClick={() => void ask(turn)}>Repeat question</button>}
                  <button className="btn quiet" onClick={() => setConfirming(true)} disabled={phase === "sending" || phase === "leaving"}>End interview</button>
                </div>
                {answered > 0 && (
                  <details className="more">
                    <summary>Your earlier answers ({answered})</summary>
                    <ol className="said">
                      {said.map((a) => (
                        <li key={a.id}>
                          <p className="soft small">{a.prompt}</p>
                          <p className="serif">{a.answer}</p>
                        </li>
                      ))}
                    </ol>
                  </details>
                )}
                <p className="small soft">{typed ? "This is a test account, so you type instead of speaking, with no time limit. " : ""}Pausing never ends your turn. Only Done answering does{!typed && ", or the 3-minute limit"}.</p>
              </>
            )}
          </div>
        </div>
      </main>
      <Confirm open={confirming} title="End the interview?" yes="End interview" no="Keep going" danger onYes={() => void end()} onNo={() => setConfirming(false)}>
        <p>
          {phase === "listening" && (typed ? text.trim() : spokenMs)
            ? "Your current answer will be included, and you'll get a report on everything you've said so far."
            : answered
              ? `You'll get a report on the ${plural(answered, "answer")} you've given.`
              : "You haven't answered anything yet, so there will be no report, and this counts as one of today's interviews. To take a break instead, close the page and come back within 30 minutes."}
        </p>
      </Confirm>
    </>
  );
}
