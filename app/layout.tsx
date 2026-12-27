import "@fontsource-variable/jost/wght.css";
import "@fontsource/noto-nastaliq-urdu/arabic-500.css";
import "./globals.css";

import type { Metadata, Viewport } from "next";
import { DIALS, START } from "@/lib/options";

export const metadata: Metadata = {
  metadataBase: new URL("https://mmhfs-hub.github.io"),
  title: "Lamha | A mechanical watch in your browser",
  description:
    "Scroll to take a mechanical watch apart, slow its ticking down, then design your own. A demo built with Next.js and three.js.",
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: DIALS[START.dial].wall };

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
