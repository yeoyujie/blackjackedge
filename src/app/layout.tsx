import type { Metadata, Viewport } from "next";
import { Bodoni_Moda, Figtree } from "next/font/google";
import { AppHeader } from "@/components/app-header";
import { TableProvider } from "@/components/table-provider";
import { authConfig } from "@/lib/auth-config";
import "./globals.css";

const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"] });
const bodoni = Bodoni_Moda({ variable: "--font-bodoni", subsets: ["latin"], style: ["normal", "italic"] });

export const metadata: Metadata = {
  title: "Hole Card: blackjack strategy trainer",
  description: "Play real shoes, drill any spot on demand, and get coached on why each play is right.",
};

export const viewport: Viewport = { themeColor: "#08291f" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  const auth = authConfig();
  return (
    <html lang="en" className={`${figtree.variable} ${bodoni.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <TableProvider auth={auth}>
          <AppHeader />
          <main className="flex-1 flex flex-col">{children}</main>
        </TableProvider>
      </body>
    </html>
  );
}
