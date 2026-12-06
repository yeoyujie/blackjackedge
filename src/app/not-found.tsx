import Link from "next/link";
import { FallbackPage, primaryAction, secondaryAction } from "@/components/fallback-page";

export const metadata = { title: "Page not found · Blackjack Edge" };

export default function NotFound() {
  return (
    <FallbackPage
      title="This page isn't in the shoe"
      actions={
        <>
          <Link href="/" className={primaryAction}>
            Back to the table
          </Link>
          <Link href="/lab" className={secondaryAction}>
            Open the Scenario Lab
          </Link>
        </>
      }
    >
      The link may be old or mistyped. Your bankroll and stats are where you left them.
    </FallbackPage>
  );
}
