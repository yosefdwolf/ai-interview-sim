import Link from "next/link";
import { Fragment } from "react";
import { GoogleButton } from "@/components/GoogleButton";
import { Ribbon, RibbonKey } from "@/components/Ribbon";
import { Shell } from "@/components/Shell";
import { currentUser } from "@/lib/auth";
import { exampleReport, exampleTurns } from "@/lib/example";

const FACTS: [string, React.ReactNode][] = [
  ["Length", "Three questions or five, each with one or two follow-ups. Three takes about 10 minutes."],
  ["Thinking time", "Silence doesn\u2019t end your turn. You do, with the Done answering button. An answer can run up to 3 minutes."],
  ["Devices", "A phone or a computer with a microphone, in a current browser. Headphones help."],
  ["Your recordings", <>You can play them back, and so can the student team that built this and the course instructor. Nobody else can. <Link href="/privacy">Privacy details</Link></>],
  ["Cost", "Free, up to three interviews a day. If one fails because of us, it doesn\u2019t count."],
];

export default async function Home() {
  const user = await currentUser();
  const [answer, followUp] = exampleTurns;
  const [review, second] = exampleReport.answers;
  const fix = exampleReport.fixes[0];
  const m = review.measures;
  const filler = new Set(review.fillers.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i)));
  const silenceBefore = (i: number) => m.pauses.find(([, end]) => Math.abs(end - answer.words[i].s) < 0.01);
  const [weakFrom, weakTo] = review.quoteRange;
  return (
    <Shell user={user}>
      <section className="marked">
        <div className="wrap">
          <div className="pitch">
            <h1>This answer ran {Math.floor(m.answerMs / 1000)} seconds. It had {m.fillerCount} filler words and no ending.</h1>
            <div className="stack">
              <p>Would you have caught that in your own? Talk through a practice interview with an AI interviewer, then get every answer back marked up like this one.</p>
              <div className="row">
                {user ? <Link className="btn" href="/setup">Start an interview</Link> : <GoogleButton />}
                <Link className="btn quiet" href="/example">See the whole report</Link>
              </div>
            </div>
          </div>
          <figure>
            <figcaption>Sample answer to &ldquo;{answer.prompt}&rdquo;</figcaption>
            <blockquote>
              {answer.words.map((w, i) => {
                const gap = silenceBefore(i);
                const weak = i >= weakFrom && i <= weakTo;
                return (
                  <Fragment key={i}>
                    {gap && <><span className="hush">{Math.round(gap[1] - gap[0])} seconds of silence</span> </>}
                    {filler.has(i) ? <mark className="f">{w.t}</mark> : weak ? <u>{w.t}</u> : w.t}{" "}
                    {i === weakTo && <><span className="aside">Worked out how?</span> </>}
                  </Fragment>
                );
              })}
            </blockquote>
            <Ribbon words={answer.words} audioMs={answer.audioMs} fillers={review.fillers} pauses={m.pauses} />
            <RibbonKey />
          </figure>
        </div>
      </section>

      <section className="after">
        <div className="wrap">
          <div>
            <h2>The interviewer hears the gap and asks</h2>
            <dl className="talk">
              <dt>Interviewer</dt>
              <dd>{followUp.prompt}</dd>
              <dt>You</dt>
              <dd>&hellip; {second.quote}.</dd>
            </dl>
            <p className="soft">Every follow-up picks up something you said, so a memorized answer only gets you so far.</p>
          </div>
          <div>
            <h2>Afterward, you learn what to change</h2>
            <div className="slip">
              <h3>{fix.title}</h3>
              <p>{fix.why}</p>
              <p><b>Next time:</b> {fix.tryThis}</p>
            </div>
            <p className="soft">A report leads with three fixes like this. Below them, click any word of an answer to hear yourself say it.</p>
          </div>
        </div>
      </section>

      <section className="facts">
        <div className="wrap">
          <h2>Before you start</h2>
          <dl>
            {FACTS.map(([term, text]) => (
              <div key={term}>
                <dt>{term}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </Shell>
  );
}
