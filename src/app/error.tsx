"use client";

import Link from "next/link";
import { useEffect } from "react";
import { FallbackPage, primaryAction, secondaryAction } from "@/components/fallback-page";

export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <FallbackPage
      title="Something went wrong"
      actions={
        <>
          <button onClick={() => retry()} className={primaryAction}>
            Try again
          </button>
          <Link href="/" className={secondaryAction}>
            Back to the table
          </Link>
        </>
      }
    >
      This page hit an error and stopped. Your bankroll and stats are saved on this device, so nothing is lost.
    </FallbackPage>
  );
}
