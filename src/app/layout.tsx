import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import type { Metadata, Viewport } from "next";
import { Bodoni_Moda, Figtree, Geist, Unbounded } from "next/font/google";
import { AppHeader } from "@/components/app-header";
import { TableProvider } from "@/components/table-provider";
import { authConfig } from "@/lib/auth-config";
import { NO_FLASH_SCRIPT } from "@/theme/appearance";
import "./globals.css";

const geist = Geist({ variable: "--font-geist", subsets: ["latin"] });
const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"], preload: false });
const bodoni = Bodoni_Moda({ variable: "--font-bodoni", subsets: ["latin"], style: ["normal", "italic"], preload: false });
const unbounded = Unbounded({ variable: "--font-unbounded", subsets: ["latin"], preload: false });

export const metadata: Metadata = {
  // Vercel sets the production hostname without a scheme; share-card image URLs need an absolute origin.
  metadataBase: new URL(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL || "blackjackedge.vercel.app"}`),
  title: "Blackjack Edge: learn to beat the house",
  description: "A free blackjack strategy trainer. Play real shoes, drill any hand on demand, and get coached on why each play is right.",
};

export const viewport: Viewport = { themeColor: "#0e1013" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  const auth = authConfig();
  return (
    <html
      lang="en"
      // Defaults match Studio dark; the inline script swaps in the player's saved theme before paint.
      data-theme="studio"
      data-scheme="dark"
      data-table="green"
      data-back="minimal"
      data-accent="blue"
      suppressHydrationWarning
      className={`${geist.variable} ${figtree.variable} ${bodoni.variable} ${unbounded.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: NO_FLASH_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">
        <TableProvider auth={auth}>
          <AppHeader />
          <main className="flex-1 flex flex-col">{children}</main>
        </TableProvider>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
