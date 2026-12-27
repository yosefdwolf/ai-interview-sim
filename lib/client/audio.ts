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
  // Without a real click the browser may never answer, and the interview must not wait for it.
  if (ctx.state !== "running") await Promise.race([ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 2000))]);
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

const VOICE_RATE = 24_000;

/** Plays 16-bit samples as they arrive. Resolves once there is something to hear. */
async function playStream(body: ReadableStream<Uint8Array>): Promise<Playing> {
  const c = await unlock();
  const reader = body.getReader();
  const nodes = new Set<AudioBufferSourceNode>();
  let finish = () => {};
  const done = new Promise<void>((r) => (finish = r));
  let guard: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  let next = 0; // when the next piece should start, on the audio clock
  const step = VOICE_RATE / c.sampleRate;
  let held = new Int16Array(0); // samples waiting to be scheduled
  let odd: number | null = null; // half a sample, when a piece of the download ends mid-sample
  let from = 0; // position inside `held`, kept between pieces so the joins are silent

  const take = (bytes: Uint8Array) => {
    const all = odd === null ? bytes : new Uint8Array([odd, ...bytes]);
    odd = all.length % 2 ? all[all.length - 1] : null;
    const view = new DataView(all.buffer, all.byteOffset, all.length - (all.length % 2));
    const joined = new Int16Array(held.length + view.byteLength / 2);
    joined.set(held);
    for (let i = 0; i < view.byteLength; i += 2) joined[held.length + i / 2] = view.getInt16(i, true);
    held = joined;
  };
  const schedule = () => {
    const count = Math.floor((held.length - 1 - from) / step);
    if (count < 1) return;
    const buffer = c.createBuffer(1, count, c.sampleRate);
    const out = buffer.getChannelData(0);
    for (let i = 0; i < count; i++) {
      const at = from + i * step;
      const k = Math.floor(at);
      out[i] = (held[k] + (held[k + 1] - held[k]) * (at - k)) / 32768;
    }
    const used = from + count * step;
    held = held.slice(Math.floor(used));
    from = used - Math.floor(used);
    const node = c.createBufferSource();
    node.buffer = buffer;
    node.connect(c.destination);
    node.onended = () => nodes.delete(node);
    nodes.add(node);
    next = Math.max(next, c.currentTime + 0.06);
    node.start(next);
    next += count / c.sampleRate;
  };
  /** Waits for a piece of the download, but never forever. */
  const read = () =>
    Promise.race([reader.read(), new Promise<never>((_, no) => setTimeout(() => no(new Error("the voice stalled")), 8000))]);

  // A third of a second in hand covers ordinary hiccups in the connection.
  let ended = false;
  while (!ended && held.length < VOICE_RATE / 3) {
    const r = await read();
    if (r.value) take(r.value);
    ended = r.done;
  }
  if (held.length < VOICE_RATE / 10) throw new Error("no voice arrived");
  schedule();

  void (async () => {
    try {
      while (!ended && !stopped) {
        const r = await read();
        if (r.value) take(r.value);
        ended = r.done;
        if (!stopped && (ended || held.length > VOICE_RATE / 8)) schedule();
      }
    } catch {
      void reader.cancel().catch(() => {}); // the rest of the question is on the screen
    }
    // Timed rather than waiting for onended, which never fires if a phone call or lock suspends audio.
    if (!stopped) guard = setTimeout(finish, Math.max(0, next - c.currentTime) * 1000 + 80);
  })();

  return {
    done,
    stop() {
      stopped = true;
      clearTimeout(guard);
      void reader.cancel().catch(() => {});
      nodes.forEach((n) => {
        try {
          n.stop();
        } catch {}
      });
      finish();
    },
  };
}

/**
 * Says the current question, or the goodbye. Null means the voice is unavailable and the words on
 * screen have to do: the browser's built-in voice would be jarring halfway through an interview.
 */
export async function say(turnId: string, line?: "goodbye"): Promise<Playing | null> {
  try {
    const ctl = new AbortController();
    const late = setTimeout(() => ctl.abort(), line ? 4000 : 12_000);
    const res = await fetch(`/api/turns/${turnId}/speech${line ? `?line=${line}` : ""}`, { signal: ctl.signal }).finally(() => clearTimeout(late));
    if (!res.ok || !res.body) throw new Error(String(res.status));
    return await playStream(res.body);
  } catch {
    return null;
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
  close(): void;
  /** Waits a moment for the last words, which are often the result, then closes. */
  finish(): Promise<string>;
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
  let caughtUp = () => {};
  const text = () => `${settled} ${interim}`.trim();
  const unplug = () => {
    closed = true;
    if (node) {
      node.port.onmessage = null;
      source?.disconnect(node);
    }
    node = null;
  };
  const close = () => {
    unplug();
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "CloseStream" }));
    ws?.close();
  };
  const finish = async () => {
    await new Promise((r) => setTimeout(r, 120)); // the last piece of sound is still on its way here
    unplug();
    if (ws?.readyState === WebSocket.OPEN) {
      const last = new Promise<void>((r) => (caughtUp = r));
      ws.send(JSON.stringify({ type: "Finalize" }));
      await Promise.race([last, new Promise((r) => setTimeout(r, 600))]);
    }
    close();
    return text();
  };
  const failed = () => {
    if (!closed) onFail();
  };
  try {
    const c = await unlock();
    workletReady ??= c.audioWorklet.addModule("/pcm-worklet.js");
    await workletReady;
    if (!source || closed) return { close, finish };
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
          if (m.from_finalize) caughtUp();
        };
        ws.onclose = failed;
      } catch {
        failed();
      }
    })();
  } catch {
    failed();
  }
  return { close, finish };
}
