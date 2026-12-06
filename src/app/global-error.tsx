"use client";

/** Shown only if the root layout itself fails, so it carries its own document and plain styles. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#0e1013", color: "#eceef1", font: "16px system-ui, sans-serif" }}>
        <title>Something went wrong · Blackjack Edge</title>
        <main style={{ maxWidth: 420, padding: 24, textAlign: "center" }}>
          <h1 style={{ fontSize: 28, fontWeight: 600, margin: "0 0 8px" }}>Something went wrong</h1>
          <p style={{ color: "#9aa1ac", margin: "0 0 24px", lineHeight: 1.5 }}>
            Blackjack Edge couldn&apos;t load. Your bankroll and stats are saved on this device, so nothing is lost.
          </p>
          <button
            onClick={() => retry()}
            style={{ border: 0, borderRadius: 6, padding: "8px 16px", background: "#eceef1", color: "#0e1013", font: "600 14px system-ui, sans-serif", cursor: "pointer" }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
