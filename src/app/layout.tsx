import type { Metadata, Viewport } from "next";
import { Cinzel, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

// Same fonts as the Favor From Him Wix Headless site:
// Plus Jakarta Sans (400–800) for everything, Cinzel 700 for the wordmark.
const body = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], variable: "--font-body", display: "swap" });
const brand = Cinzel({ subsets: ["latin"], weight: ["700"], variable: "--font-brand", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Housing Assistance Application · Favor From Him", template: "%s · Favor From Him" },
  description: "Apply for housing-location support, deposit and first-month's rent help, and utility assistance from Favor From Him Inc.",
  icons: { icon: "/logo.png" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0B1215" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${body.variable} ${brand.variable}`}>
      <body>{children}</body>
    </html>
  );
}
