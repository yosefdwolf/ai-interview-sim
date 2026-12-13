import type { MicProblem } from "@/lib/client/audio";

export function MicHelp({ problem }: { problem: MicProblem }) {
  if (problem === "unsupported")
    return (
      <div className="notice bad" role="alert">
        <b>This browser can&rsquo;t record audio.</b> Open this page in a current version of Chrome, Edge or Safari. If you followed a link inside another app, open it in your browser instead.
      </div>
    );
  if (problem === "missing")
    return (
      <div className="notice bad" role="alert">
        <b>No microphone found.</b> Plug one in or connect your headset, then try again.
      </div>
    );
  if (problem === "busy")
    return (
      <div className="notice bad" role="alert">
        <b>The microphone didn&rsquo;t open.</b> Another app may be using it. Close any calls or recorders, then try again.
      </div>
    );
  return (
    <div className="notice bad" role="alert">
      <b>Your browser is blocking the microphone.</b>
      <ul>
        <li><b>Chrome or Edge:</b> click the icon to the left of the web address, then set Microphone to Allow.</li>
        <li><b>Safari on a Mac:</b> open Safari &gt; Settings for This Website, then set Microphone to Allow.</li>
        <li><b>iPhone:</b> open Settings &gt; Apps &gt; Safari &gt; Microphone, then choose Allow.</li>
      </ul>
      <p style={{ marginTop: 8 }}>Then reload this page.</p>
    </div>
  );
}
