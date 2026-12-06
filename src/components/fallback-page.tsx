import type { ReactNode } from "react";

/** Shared layout for the page-not-found and error screens: a face-down card, a heading and the way back. */
export function FallbackPage({ title, children, actions }: { title: string; children: ReactNode; actions: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-6 px-6 py-16 text-center">
      <div aria-hidden className="h-24 w-16 rotate-6 rounded-lg bg-[#b3342b] p-1.5 shadow-xl ring-4 ring-[#f4f1e8]">
        <div className="h-full w-full rounded-[5px] ring-1 ring-[#f4f1e8]/50" />
      </div>
      <div className="flex flex-col gap-2">
        <h1 className="font-display display-italic text-3xl text-fg">{title}</h1>
        <p className="text-muted">{children}</p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">{actions}</div>
    </div>
  );
}

export const primaryAction = "rounded-md bg-primary px-4 py-2 text-sm font-semibold text-on-primary hover:bg-primary-hover";
export const secondaryAction = "rounded-md px-4 py-2 text-sm font-semibold text-fg ring-1 ring-fg/15 hover:bg-fg/5";
