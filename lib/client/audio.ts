/**
 * One microphone and one audio context for the whole visit. The context is unlocked by a click
 * (Safari requires that), so the interviewer can speak later without another click.
 */
let ctx: AudioContext | null = null;
let stream: MediaStream | null = null;
let analyser: AnalyserNode | null = null;
let source: MediaStreamAudioSourceNode | null = null;
let workletReady: Promise<void> | null = null;

export type MicProblem = "blocked" | "missing" | "busy" | "unsupported";

export function supported() {
  return (
    typeof window !== "undefined" &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof MediaRecorder !== "undefined" &&
    typeof AudioContext !== "undefined" &&
    !!recordingType()
  );
}

function recordingType() {
  return ["audio/webm;codecs=opus", "audio/mp4", "audio/webm", "audio/ogg;codecs=opus"].find((t) => MediaRecorder.isTypeSupported(t));
}

/** Call from a click. */
export async function unlock() {
  ctx ??= new AudioContext();
  if (ctx.state !== "running") await ctx.resume().catch(() => {});
  return ctx;
}
export const unlocked = () => ctx?.state === "running";

export const micLive = () => !!stream?.getAudioTracks().some((t) => t.readyState === "live");
export const micName = () => stream?.getAudioTracks()[0]?.label || "Default microphone";

export async function openMic(): Promise<MicProblem | null> {
  if (!supported()) return "unsupported";
  const c = await unlock();
  if (micLive()) return null;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
  } catch (e) {
    const name = (e as DOMException).name;
    if (name === "NotAllowedError" || name === "SecurityError") return "blocked";
    if (name === "NotFoundError" || name === "OverconstrainedError") return "missing";
    return "busy";
  }
  source?.disconnect();
  source = c.createMediaStreamSource(stream);
  analyser = c.createAnalyser();
  analyser.fftSize = 1024;
  source.connect(analyser);
  return null;
}

export function closeMic() {
  stream?.getTracks().forEach((t) => t.stop());
  source?.disconnect();
  stream = null;
  source = null;
  analyser = null;
}

/** Loudness from 0 to 1. Ordinary speech is around 0.2 to 0.8. */
export function level() {
  if (!analyser) return 0;
  const buf = new Float32Array(analyser.fftSize);
  analyser.getFloatTimeDomainData(buf);
  let sum = 0;
  for (const v of buf) sum += v * v;
  return Math.min(1, Math.sqrt(sum / buf.length) * 6);
}
export const VOICE_LEVEL = 0.12;

export interface Playing {
  done: Promise<void>;
  stop(): void;
}

async function playMp3(data: ArrayBuffer): Promise<Playing> {
  const c = await unlock();
  const audio = await c.decodeAudioData(data);
  const node = c.createBufferSource();
  node.buffer = audio;
  node.connect(c.destination);
  let finish = () => {};
  const done = new Promise<void>((r) => (finish = r));
  node.onended = () => finish();
  // If the context is suspended mid-sentence (a phone call, a locked screen) onended never fires.
  const guard = setTimeout(finish, audio.duration * 1000 + 3000);
  void done.then(() => clearTimeout(guard));
  node.start();
  return {
    done,
    stop() {
      try {
        node.stop();
      } catch {}
      finish();
    },
  };
}

function deviceVoice(text: string): Playing | null {
  if (!("speechSynthesis" in window)) return null;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-US";
  let finish = () => {};
  const done = new Promise<void>((r) => (finish = r));
  u.onend = u.onerror = () => finish();
  const guard = setTimeout(finish, 4000 + text.length * 90);
  void done.then(() => clearTimeout(guard));
  speechSynthesis.speak(u);
  return {
    done,
    stop() {
      speechSynthesis.cancel();
      finish();
    },
  };
}

/** The interviewer's voice, or the device's own voice if that fails. Null means text only. */
export async function say(turnId: string, text: string): Promise<Playing | null> {
  try {
    const res = await fetch(`/api/turns/${turnId}/speech`, { signal: AbortSignal.timeout(9000) });
    if (!res.ok) throw new Error(String(res.status));
    return await playMp3(await res.arrayBuffer());
  } catch {
    return deviceVoice(text);
  }
}

/** Three rising notes, for the speaker test. */
export async function testSound() {
  const c = await unlock();
  [523, 659, 784].forEach((f, i) => {
    const at = c.currentTime + i * 0.22;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.frequency.value = f;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.25, at + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.4);
    osc.connect(gain).connect(c.destination);
    osc.start(at);
    osc.stop(at + 0.42);
  });
}

export interface Take {
  stop(): Promise<Blob>;
  cancel(): void;
}

export function record(): Take {
  const type = recordingType()!;
  const rec = new MediaRecorder(stream!, { mimeType: type, audioBitsPerSecond: 32_000 });
  const parts: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
  rec.start(1000);
  return {
    stop: () =>
      new Promise((resolve) => {
        const finish = () => resolve(new Blob(parts, { type: type.split(";")[0] }));
        if (rec.state === "inactive") return finish();
        rec.onstop = finish;
        rec.stop();
      }),
    cancel() {
      rec.ondataavailable = null;
      if (rec.state !== "inactive") rec.stop();
    },
  };
}

export interface Captions {
  /** Closes the socket and returns everything heard so far. */
  close(): string;
}

/**
 * Live captions. Only for reading along: the recording is what gets transcribed and saved, so if
 * this fails the interview carries on without it.
 */
export async function captions(interviewId: string, onText: (text: string) => void, onFail: () => void): Promise<Captions> {
  let settled = "";
  let interim = "";
  let closed = false;
  let ws: WebSocket | null = null;
  let node: AudioWorkletNode | null = null;
  const waiting: ArrayBuffer[] = [];
  const text = () => `${settled} ${interim}`.trim();
  const close = () => {
    closed = true;
    if (node) {
      node.port.onmessage = null;
      source?.disconnect(node);
    }
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "CloseStream" }));
    ws?.close();
    return text();
  };
  const failed = () => {
    if (!closed) onFail();
  };
  try {
    const c = await unlock();
    workletReady ??= c.audioWorklet.addModule("/pcm-worklet.js");
    await workletReady;
    if (!source || closed) return { close };
    node = new AudioWorkletNode(c, "pcm", { numberOfOutputs: 0 });
    node.port.onmessage = (e) => {
      if (ws?.readyState === WebSocket.OPEN) ws.send(e.data);
      else if (waiting.length < 100) waiting.push(e.data); // ten seconds, while connecting
    };
    source.connect(node);
    void (async () => {
      try {
        const res = await fetch(`/api/interviews/${interviewId}/captions`, { method: "POST" });
        if (!res.ok) throw new Error();
        const { token, url } = await res.json();
        if (closed) return;
        ws = new WebSocket(url, ["bearer", token]);
        ws.onopen = () => waiting.splice(0).forEach((b) => ws!.send(b));
        ws.onmessage = (e) => {
          const m = JSON.parse(e.data);
          const t = m.channel?.alternatives?.[0]?.transcript;
          if (m.type !== "Results" || typeof t !== "string") return;
          if (m.is_final) {
            settled = `${settled} ${t}`.trim();
            interim = "";
          } else interim = t;
          if (!closed) onText(text());
        };
        ws.onclose = failed;
      } catch {
        failed();
      }
    })();
  } catch {
    failed();
  }
  return { close };
}
