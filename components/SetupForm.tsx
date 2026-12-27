"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ApiError, call } from "@/lib/client/api";
import { closeMic, level, micLive, micName, openMic, supported, testSound, unlock, VOICE_LEVEL, type MicProblem } from "@/lib/client/audio";
import type { Allowance } from "@/lib/interviews";
import { Meter } from "./Meter";
import { MicHelp } from "./MicHelp";
import { When } from "./When";

const IDEAS = ["Software intern", "Data analyst", "Marketing assistant", "Nurse", "Teacher", "Accountant"];

export function SetupForm({ allowance, lastRole, typed }: { allowance: Allowance; lastRole: string; typed: boolean }) {
  const router = useRouter();
  const [role, setRole] = useState(lastRole);
  const [length, setLength] = useState<3 | 5>(3);
  const micStatus = useRef<HTMLParagraphElement>(null);
  const [mic, setMic] = useState<"off" | "opening" | "on">("off");
  const [problem, setProblem] = useState<MicProblem | null>(null);
  const [heard, setHeard] = useState(false);
  const [sounded, setSounded] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");
  const [capped, setCapped] = useState(!allowance.unlimited && allowance.left === 0);

  // With no microphone check in the way, a fast click could land before this page's code has loaded.
  const [loaded, setLoaded] = useState(!typed);

  useEffect(() => {
    setLoaded(true);
    if (typed) return;
    if (!supported()) setProblem("unsupported");
    else
      navigator.permissions
        ?.query({ name: "microphone" as PermissionName })
        .then((p) => p.state === "denied" && setProblem("blocked"))
        .catch(() => {});
    // Leaving for any page but the interview turns the microphone off.
    return () => {
      if (!location.pathname.startsWith("/interview/")) closeMic();
    };
  }, [typed]);

  useEffect(() => {
    if (mic !== "on") return;
    micStatus.current?.focus({ preventScroll: true }); // the button that had focus is gone
    let loud = 0;
    const t = setInterval(() => {
      if (!micLive()) {
        setMic("off");
        setHeard(false);
        setProblem("missing");
      } else if (level() > VOICE_LEVEL && ++loud === 4) setHeard(true);
    }, 80);
    return () => clearInterval(t);
  }, [mic]);

  async function turnOn() {
    setMic("opening");
    setProblem(null);
    const p = await openMic();
    setProblem(p);
    setMic(p ? "off" : "on");
  }

  async function start() {
    setStarting(true);
    setError("");
    if (typed) void unlock(); // everyone else did this by turning on the microphone
    try {
      const { id } = await call<{ id: string }>("/api/interviews", { json: { role, length }, timeoutMs: 55_000 });
      router.push(`/interview/${id}`);
    } catch (e) {
      if (e instanceof ApiError && e.code === "daily_limit") setCapped(true);
      else setError((e as Error).message);
      setStarting(false);
    }
  }

  const ready = loaded && (typed || (mic === "on" && heard)) && !capped;
  return (
    <form className="setup" onSubmit={(e) => (e.preventDefault(), ready && !starting && void start())}>
      <div className="stack" style={{ "--gap": "26px" } as React.CSSProperties}>
        <div className="field">
          <label htmlFor="role">Target role <span className="soft" style={{ fontWeight: 400 }}>(optional)</span></label>
          <input id="role" type="text" disabled={!loaded} maxLength={80} value={role} onChange={(e) => setRole(e.target.value)} placeholder="Software intern" list="roles" autoComplete="off" aria-describedby="role-help" />
          <datalist id="roles">{IDEAS.map((r) => <option key={r} value={r} />)}</datalist>
          <p id="role-help" className="small soft" style={{ marginTop: 6 }}>Questions will suit this role. They stay about your experience, not technical knowledge.</p>
        </div>
        <fieldset>
          <legend className="legend">Length</legend>
          <div className="choices" inert={!loaded}>
            <label className="choice">
              <input type="radio" name="length" checked={length === 3} onChange={() => setLength(3)} />
              <b>Short</b>
              <span className="small soft">3 questions, about 10 minutes</span>
            </label>
            <label className="choice">
              <input type="radio" name="length" checked={length === 5} onChange={() => setLength(5)} />
              <b>Standard</b>
              <span className="small soft">5 questions, about 20 minutes</span>
            </label>
          </div>
          <p className="small soft" style={{ marginTop: 8 }}>Each question gets one or two follow-ups. You can stop early and still get a report.</p>
        </fieldset>
      </div>

      <section className="panel checks" aria-labelledby="checks">
        <h2 id="checks">Sound check</h2>
        {typed ? (
          <p style={{ margin: "10px 0 18px" }}><b>No microphone needed.</b> This is a test account, so you type your answers. Everyone else turns on a microphone here and speaks.</p>
        ) : <div className="check">
          <span className={`tick ${heard ? "on" : ""}`} aria-hidden="true">✓</span>
          <div className="stack" style={{ "--gap": "10px" } as React.CSSProperties}>
            <h3>Microphone</h3>
            {problem && <MicHelp problem={problem} />}
            {mic === "on" ? (
              <>
                <Meter on />
                <p role="status" ref={micStatus} tabIndex={-1}>{heard ? <b>We can hear you.</b> : "Say a few words, such as your name and today's date."}</p>
                <p className="small soft">Using: {micName()}</p>
              </>
            ) : (
              problem !== "unsupported" && (
                <button type="button" className="btn slim" onClick={turnOn} disabled={mic === "opening"}>
                  {mic === "opening" ? "Choose Allow when your browser asks" : problem ? "Try again" : "Turn on microphone"}
                </button>
              )
            )}
          </div>
        </div>}
        <div className="check">
          <span className={`tick ${sounded ? "on" : ""}`} aria-hidden="true">✓</span>
          <div className="stack" style={{ "--gap": "10px" } as React.CSSProperties}>
            <h3>Speakers</h3>
            <p className="small soft">The interviewer speaks every question aloud. {sounded ? "Didn't hear three notes? Turn up the volume, and on an iPhone turn off silent mode." : "Headphones work best."}</p>
            <button type="button" className="btn quiet slim" onClick={() => (void testSound(), setSounded(true))}>
              {sounded ? "Play it again" : "Play a test sound"}
            </button>
          </div>
        </div>
      </section>

      <div className="stack go">
        {error && <p className="notice bad" role="alert">{error}</p>}
        <div className="stack" style={{ "--gap": "10px" } as React.CSSProperties}>
          <button className="btn" style={{ width: "100%" }} disabled={!ready || starting}>
            {starting ? "Writing your questions…" : "Start interview"}
          </button>
          <p className="small soft" role="status">
            {!allowance.unlimited && allowance.left === 0 ? (
              "No interviews left today."
            ) : capped ? (
              <><b>You&rsquo;ve used all 3 interviews for today.</b> You can start again <When iso={allowance.resetsAt} style="reset" />.</>
            ) : starting ? (
              "This takes a few seconds. The interviewer will speak first."
            ) : !loaded ? (
              "One moment."
            ) : !ready ? (
              mic === "on" ? "Say a few words to finish the microphone check." : "Check your microphone to continue."
            ) : allowance.unlimited ? (
              "No daily limit on your account."
            ) : (
              `${allowance.left} of 3 interviews left today.`
            )}
          </p>
        </div>
      </div>
    </form>
  );
}
