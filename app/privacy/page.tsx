import type { Metadata } from "next";
import { Shell } from "@/components/Shell";
import { currentUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Privacy" };

export default async function Privacy() {
  return (
    <Shell user={await currentUser()}>
      <div className="wrap prose" style={{ maxWidth: 760 }}>
        <h1>Privacy</h1>
        <p>Interview Simulator is a student project for a college course. This page says what it keeps and who can see it.</p>
        <h2>What is saved</h2>
        <ul>
          <li>Your name and email address, from Google. We never see your Google password.</li>
          <li>The recording and transcript of every answer, your reports, and any rating you give.</li>
          <li>A log of each request made to the AI services, which includes your transcripts.</li>
        </ul>
        <h2>Who can see it</h2>
        <ul>
          <li>You.</li>
          <li>The student team that runs this site, and the course instructor, to improve the product.</li>
          <li>Nobody else. Recordings have no public address, and another user who opens your link sees nothing.</li>
        </ul>
        <h2>Which companies process it</h2>
        <ul>
          <li><b>Deepgram</b> turns your speech into text and gives the interviewer its voice. We send every request with its model-training opt-out switched on.</li>
          <li><b>OpenAI</b> writes the questions, follow-ups and report from the text of your answers. It doesn&rsquo;t receive your recordings, and it doesn&rsquo;t train its models on what we send. It may keep a copy for up to 30 days to check for misuse.</li>
          <li><b>Railway</b> hosts the site, its database and the recordings.</li>
          <li><b>Google</b> handles sign-in.</li>
        </ul>
        <p>Nothing is sold, and there are no ads or trackers. The only cookies are the ones that sign you in and keep you signed in.</p>
        <h2>Deleting</h2>
        <p>Deleting an interview removes it from your History. The team and the instructor keep their copy, marked as deleted by you. When you delete, you can also choose to erase your recordings for good, and then nobody can play them. The transcript and report stay. To have your data erased completely, ask the team in the class Slack channel.</p>
      </div>
    </Shell>
  );
}
