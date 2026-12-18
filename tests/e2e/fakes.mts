import { createServer, type IncomingMessage } from "node:http";
import { WebSocketServer } from "ws";

/** Local stand-ins for Deepgram and OpenAI. They check requests the way the real ones do. */
export const control = {
  /** What the next recordings "say". The default is used when the queue is empty. */
  answers: [] as string[],
  /** Number of upcoming calls to fail, by step. */
  fail: {} as Record<string, number>,
  delayMs: {} as Record<string, number>,
  seen: [] as { step: string; body: any }[],
  captionsUp: true,
};
export const DEFAULT = "So last year I um worked with Marguerite on a library app and we had 37 bugs to fix before the launch. I wrote a script that sorted them by risk. In the end we fixed them all and launched on time.";

function words(text: string) {
  let at = 1.2;
  return text.split(" ").map((w) => {
    const pause = /^\{(\d+)\}$/.exec(w);
    if (pause) return (at += Number(pause[1])), null;
    const out = { word: w.toLowerCase().replace(/[.,]/g, ""), punctuated_word: w, start: at, end: at + 0.3, confidence: 0.99 };
    at += 0.36;
    return out;
  }).filter((w) => w !== null);
}

const read = async (req: IncomingMessage) => {
  const parts: Buffer[] = [];
  for await (const c of req) parts.push(c as Buffer);
  return Buffer.concat(parts);
};

function model(prompt: string) {
  const plan = /Write (\d) behavioral/.exec(prompt);
  if (plan) return ["plan", { questions: Array.from({ length: +plan[1] }, (_, i) => `Tell me about time number ${i + 1} when a project went badly.`) }] as const;
  if (prompt.includes("Write your next follow-up")) {
    const last = prompt.split("<answer>").at(-1)!;
    const name = /with ([A-Z]\w+)/.exec(last)?.[1] ?? "that";
    const another = !prompt.includes("already asked one follow-up") || prompt.includes("time number 1 ");
    return ["followup", { detail: name, askAnother: another, followUp: another ? `You mentioned ${name}. What did you do yourself?` : "" }] as const;
  }
  if (prompt.includes("Review each answer")) {
    const answers = [...prompt.matchAll(/Answer (\d+) \([\s\S]*?<answer>([\s\S]*?)<\/answer>([\s\S]*?)(?=\n\nAnswer|\n\nReview)/g)].map((m) => ({
      answer: +m[1], verdict: "solid", note: "You gave a real example and a clear ending.",
      // The second answer is misquoted on purpose: the app must not show words that were never said.
      quote: +m[1] === 2 ? "words nobody ever said here" : m[2].split(" ").slice(0, 6).join(" "),
      situation: true, task: true, action: true, result: false,
      rambling: false, ramblingWhy: "", ramblingQuote: "",
      fillers: [...m[3].matchAll(/^([\d.]+):/gm)].map((x) => ({ id: x[1], filler: true })),
    }));
    return ["review", { answers }] as const;
  }
  const fix = (n: number) => ({ title: `Fix number ${n}`, why: "It happened here.", tryThis: "Say the result first.", answer: n === 3 ? 99 : 1 });
  return ["overall", { grade: 3, summary: "Clear stories with soft endings.", strength: "Answer 1 named a real number.", first: fix(1), second: fix(2), third: fix(3),
    ...(prompt.includes("Last interview, the first thing to fix was \"Fix number 1\"") && { lastFix: { result: "partly", note: "Answer 1 said the result first." } }) }] as const;
}

export function startFakes(port: number, voice: Buffer) {
  const server = createServer(async (req, res) => {
    const url = new URL(req.url!, "http://x");
    const body = await read(req);
    const json = (code: number, v: unknown) => (res.writeHead(code, { "content-type": "application/json" }), res.end(JSON.stringify(v)));
    const gate = async (step: string, b?: unknown) => {
      control.seen.push({ step, body: b });
      if (control.delayMs[step]) await new Promise((r) => setTimeout(r, control.delayMs[step]));
      if (control.fail[step] > 0) {
        control.fail[step]--;
        json(500, { error: "made to fail" });
        return false;
      }
      return true;
    };

    if (url.pathname === "/v1/responses") {
      if (req.headers.authorization !== "Bearer test-openai") return json(401, {});
      const b = JSON.parse(body.toString());
      if (b.store !== false) return json(400, { error: { message: "answers must not be stored" } });
      if (b.text?.format?.type !== "json_schema" || !b.text.format.strict || b.temperature !== undefined) return json(400, { error: { message: "bad request" } });
      const [step, out] = model(b.input);
      if (!(await gate(step, b))) return;
      return json(200, {
        id: "resp_1", object: "response", status: "completed", model: b.model, error: null, incomplete_details: null,
        output: [
          { type: "reasoning", id: "rs_1", summary: [] },
          { type: "message", id: "msg_1", role: "assistant", status: "completed", content: [{ type: "output_text", text: JSON.stringify(out), annotations: [] }] },
        ],
        usage: { input_tokens: 1000, input_tokens_details: { cached_tokens: 0 }, output_tokens: 200, output_tokens_details: { reasoning_tokens: 50 }, total_tokens: 1200 },
      });
    }
    if (url.pathname.startsWith("/v1/")) {
      if (req.headers.authorization !== "Token test-deepgram") return json(401, {});
      if (url.pathname === "/v1/auth/grant") return control.captionsUp ? json(200, { access_token: "short-lived", expires_in: 30 }) : json(403, {});
      if (url.searchParams.get("mip_opt_out") !== "true") return json(400, { err: "privacy flag missing" });
      if (url.pathname === "/v1/speak") {
        if (!(await gate("speak", JSON.parse(body.toString())))) return;
        if (url.searchParams.get("encoding") !== "linear16" || url.searchParams.get("container") !== "none") return json(400, { err: "the page plays raw samples" });
        // In uneven pieces with gaps, the way a real voice arrives.
        res.writeHead(200, { "content-type": "audio/l16" });
        const samples = voice.subarray(voice.indexOf("data") + 8);
        for (let i = 0; i < samples.length; i += 7001) {
          res.write(samples.subarray(i, i + 7001));
          await new Promise((r) => setTimeout(r, 30));
        }
        return res.end();
      }
      if (url.searchParams.get("model") === "nova-3") return json(400, { err: "nova-3 drops filler words" });
      if (!(await gate("listen", { bytes: body.length, type: req.headers["content-type"] }))) return;
      const w = words(control.answers.shift() ?? DEFAULT);
      return json(200, { metadata: { duration: (w.at(-1)?.end ?? 2) + 0.8 }, results: { channels: [{ alternatives: [{ transcript: "", words: w }] }] } });
    }
    json(404, {});
  });

  const wss = new WebSocketServer({ server, handleProtocols: (p) => (p.has("bearer") && p.has("short-lived") ? "bearer" : false) });
  wss.on("connection", (ws) => {
    let bytes = 0;
    const script = DEFAULT.split(" ");
    ws.on("message", (m, binary) => {
      if (!binary) return ws.close();
      bytes += (m as Buffer).length;
      const n = Math.floor(bytes / 9600); // about three words a second
      if (n <= script.length) ws.send(JSON.stringify({ type: "Results", is_final: false, channel: { alternatives: [{ transcript: script.slice(0, n).join(" ") }] } }));
    });
  });
  return new Promise<() => void>((ok) => server.listen(port, () => ok(() => (wss.close(), server.close()))));
}
