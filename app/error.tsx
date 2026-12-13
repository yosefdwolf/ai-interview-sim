"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main id="main">
      <div className="wrap narrow stack">
        <h1>This page didn&rsquo;t load</h1>
        <p className="soft">Something went wrong on our side. Anything you already recorded is saved.</p>
        <div className="row">
          <button className="btn" onClick={reset}>Try again</button>
          <a className="btn quiet" href="/">Go to the home page</a>
        </div>
      </div>
    </main>
  );
}
