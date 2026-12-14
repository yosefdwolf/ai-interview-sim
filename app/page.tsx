import Link from "next/link";
import { GoogleButton } from "@/components/GoogleButton";
import { Ribbon, RibbonKey } from "@/components/Ribbon";
import { Shell } from "@/components/Shell";
import { currentUser } from "@/lib/auth";
import { exampleReport, exampleTurns } from "@/lib/example";

export default async function Home() {
  const user = await currentUser();
  const turn = exampleTurns[0];
  const review = exampleReport.answers[0];
  const m = review.measures;
  return (
    <Shell user={user}>
      <div className="wrap">
        <section className="hero">
          <div className="stack" style={{ "--gap": "22px" } as React.CSSProperties}>
            <h1>Practice the interview out loud. Hear what they&rsquo;d hear.</h1>
            <p className="lead">
              An interviewer asks behavioral questions, listens for as long as you need, and follows up on what you said. Then you get a report with the three things to fix first.
            </p>
            <div className="row">
              {user ? <Link className="btn" href="/setup">Start an interview</Link> : <GoogleButton />}
              <Link className="btn quiet" href="/example">See a sample report</Link>
            </div>
            <p className="small soft">Free. Any Google account works. A short interview takes about 10 minutes.</p>
          </div>
          <figure className="sheet stack">
            <p className="said">
              {turn.words.slice(0, 36).map((w, i) =>
                review.fillers.some(([a, b]) => i >= a && i <= b) ? <span key={i}><mark className="f">{w.t}</mark> </span> : <span key={i}>{w.t} </span>,
              )}
              …
            </p>
            <Ribbon words={turn.words} audioMs={turn.audioMs} fillers={review.fillers} pauses={m.pauses} />
            <RibbonKey />
            <figcaption className="small soft">
              From the sample report: one {Math.floor(m.answerMs / 1000)}-second answer, drawn to scale. {m.fillerCount} filler words, {m.pauses.length} long pauses, and no clear result.
            </figcaption>
          </figure>
        </section>
      </div>

      <section className="band" id="how">
        <div className="wrap">
          <h2>How it works</h2>
          <ol className="steps">
            <li><h3>Set up in a minute</h3><p className="soft">Type the role you want, if you have one. Pick 3 or 5 questions. Check your microphone and speakers.</p></li>
            <li><h3>Talk it through</h3><p className="soft">Answer out loud. Pausing to think never cuts you off: your turn ends when you click Done answering. Each question gets one or two follow-ups.</p></li>
            <li><h3>Read your report</h3><p className="soft">See what worked, what to fix, and your own words quoted back. Click any word to hear yourself say it.</p></li>
          </ol>
        </div>
      </section>

      <section className="band">
        <div className="wrap">
          <h2>What gets measured</h2>
          <table className="defs">
            <thead><tr><th>Measure</th><th>What it is</th><th>Flagged when</th></tr></thead>
            <tbody>
              <tr><th>Filler words</th><td>um, uh, basically, and like, you know, I mean, sort of and kind of when they add nothing</td><td data-l="Flagged when">More than 5 a minute</td></tr>
              <tr><th>Answer length</th><td>From your first word until you finish</td><td data-l="Flagged when">Under 30 seconds or over 2 minutes</td></tr>
              <tr><th>Rambling</th><td>Repeating a point, or never reaching a result</td><td data-l="Flagged when">It happens, with a quote showing where</td></tr>
              <tr><th>Time to start</th><td>From the end of the question to your first word</td><td data-l="Flagged when">Over 10 seconds</td></tr>
              <tr><th>Pauses and pace</th><td>Silences over 3 seconds, and words a minute</td><td data-l="Flagged when">Never. Shown for information</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="band">
        <div className="wrap narrow" style={{ margin: 0, marginInline: "auto", maxWidth: 1040 }}>
          <h2>Before you sign in</h2>
          <details className="qa"><summary>Who can hear my recordings?</summary><p>You, the student team that built this, and the course instructor, who use them to improve the product. Other users can&rsquo;t. <Link href="/privacy">Read the privacy page</Link>.</p></details>
          <details className="qa"><summary>Does it work on a phone?</summary><p>Yes, in current Safari or Chrome. Headphones help, and so does a quiet room.</p></details>
          <details className="qa"><summary>How many interviews can I do?</summary><p>Three a day. One that fails because of a problem on our side doesn&rsquo;t count.</p></details>
        </div>
      </section>
    </Shell>
  );
}
