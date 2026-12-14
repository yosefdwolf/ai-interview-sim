import type { Metadata } from "next";
import Link from "next/link";
import { Answers, Fixes, SinceLast } from "@/components/Report";
import { Shell } from "@/components/Shell";
import { currentUser } from "@/lib/auth";
import { exampleReport, exampleTurns } from "@/lib/example";

export const metadata: Metadata = { title: "Sample report" };

export default async function Example() {
  const user = await currentUser();
  return (
    <Shell user={user}>
      <div className="wrap stack" style={{ maxWidth: 860, "--gap": "32px" } as React.CSSProperties}>
        <div>
          <h1>Sample report</h1>
          <p className="soft" style={{ marginTop: 8 }}>The person and answers here are made up. In your own report you can also play each recording and click any word to hear it.</p>
        </div>
        <div className="stack">
          <p style={{ fontSize: "1.15rem" }}>{exampleReport.summary}</p>
          <p><b>What worked:</b> {exampleReport.strength}</p>
        </div>
        <SinceLast report={exampleReport} />
        <Fixes report={exampleReport} />
        <Answers turns={exampleTurns} report={exampleReport} audio={false} />
        <div className="row"><Link className="btn" href="/setup">Try it yourself</Link></div>
      </div>
    </Shell>
  );
}
