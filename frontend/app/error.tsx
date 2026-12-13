"use client";

export default function GrowError({ reset }: { reset: () => void }) {
  return (
    <main className="container">
      <section className="panel stack" aria-labelledby="recovery-title">
        <h1 id="recovery-title">This page couldn’t finish loading</h1>
        <p>Try again, or reload to get the latest version. Saved workspace data is not deleted.</p>
        <div className="row">
          <button onClick={() => reset()}>Try again</button>
          <button onClick={() => window.location.reload()}>Reload page</button>
          <a href="/">Go to homepage</a>
        </div>
      </section>
    </main>
  );
}
