import type { Metadata } from "next";
import Link from "next/link";
import { Shell } from "@/components/Shell";
import { currentUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Guide" };

export default async function Guide() {
  return (
    <Shell user={await currentUser()}>
      <div className="wrap prose" style={{ maxWidth: 760 }}>
        <h1>Guide</h1>
        <p className="soft">Everything the simulator does, in the order you&rsquo;ll meet it.</p>

        <h2>Your first interview</h2>
        <ol>
          <li><b>Sign in with Google</b> and read the recording notice.</li>
          <li><b>Set up.</b> Type a target role if you have one, and choose Short (3 questions) or Standard (5 questions).</li>
          <li><b>Do the sound check.</b> Turn on the microphone and say a few words. Start unlocks once we hear you.</li>
          <li><b>Answer out loud.</b> The interviewer speaks first. Your turn starts when it finishes.</li>
          <li><b>Click Done answering</b> when you&rsquo;re finished. The interviewer asks one or two follow-ups, then moves on.</li>
          <li><b>Read your report.</b> It opens by itself, usually in under a minute.</li>
        </ol>

        <h2>During the interview</h2>
        <ul>
          <li>Pause for as long as you like. Silence never ends your turn.</li>
          <li>You have 3 minutes for each answer, counted from your first word. You&rsquo;ll see a warning at 2:30.</li>
          <li>Missed the question? Click Repeat question before you start talking.</li>
          <li>The live transcript is a quick draft and can be wrong. Your report uses a more careful one made from the recording.</li>
          <li>Open <b>Your earlier answers</b> to look back at what you&rsquo;ve already said.</li>
          <li>End interview stops at any point. You&rsquo;ll get a report on the answers you gave.</li>
        </ul>

        <h2>A good shape for an answer</h2>
        <p>Most behavioral answers work best in four parts. The report checks your main answers for each one.</p>
        <ul>
          <li><b>Situation:</b> where and when, in a sentence or two.</li>
          <li><b>Task:</b> what you had to get done.</li>
          <li><b>Action:</b> what you did yourself. This should be the longest part.</li>
          <li><b>Result:</b> how it ended, with a number if you have one.</li>
        </ul>

        <h2>Reading your report</h2>
        <ul>
          <li><b>The grade</b> at the top, from 1 to 5, is how ready you are for a real interview. 5 means every main answer was a specific story with what you did and how it ended. 3 means some answers were missing a part. 1 means the answers didn&rsquo;t really address the questions.</li>
          <li><b>Since last time</b> appears from your second report on. It says whether you did the first thing your last report asked for, and how many of your main answers were complete stories, with all four parts.</li>
          <li><b>Top 3 things to fix</b> are in order, most important first. Each one links to the answer it&rsquo;s about.</li>
          <li><b>The bar under each answer</b> is that answer drawn to scale: your words, filler words in yellow, and long silences striped. Click it to play from that point.</li>
          <li><b>The transcript</b> highlights every filler word. Click a word to hear it.</li>
          <li><b>Filler words</b> are um, uh and basically, plus so, like, you know, I mean, sort of, kind of, right, well, yeah, actually and literally when they add nothing. &ldquo;I like databases&rdquo; doesn&rsquo;t count.</li>
          <li><b>Red numbers</b> are flags: more than 5 fillers a minute, an answer under 30 seconds or over 2 minutes, or more than 10 seconds before starting. Follow-up answers are often short, so those are only flagged if the answer needs work.</li>
        </ul>
        <p>The notes are written by AI and can be wrong. Times are measured from your recording. The filler count can be off by one or two, because AI decides whether a &ldquo;like&rdquo; or a &ldquo;so&rdquo; meant anything.</p>

        <h2>If something goes wrong</h2>
        <ul>
          <li><b>The microphone is blocked.</b> Setup shows the steps for your browser.</li>
          <li><b>You can&rsquo;t hear the interviewer.</b> The question is always on screen. On an iPhone, turn off silent mode.</li>
          <li><b>The page closed or the internet dropped.</b> Your finished answers are saved. Open the interview from <Link href="/history">History</Link> within 30 minutes to continue, or get a report on what you have.</li>
          <li><b>An answer won&rsquo;t send.</b> The recording stays on the page. Click Send my answer again.</li>
          <li><b>The interview failed on our side.</b> It doesn&rsquo;t count toward your 3 a day.</li>
        </ul>

        <h2>Limits</h2>
        <p>You can start 3 interviews a day. The count resets at midnight, New York time. The interviewer speaks and understands English only.</p>
        <div className="row" style={{ marginTop: 28 }}>
          <Link className="btn" href="/setup">Start an interview</Link>
          <Link className="btn quiet" href="/example">See a sample report</Link>
        </div>
      </div>
    </Shell>
  );
}
