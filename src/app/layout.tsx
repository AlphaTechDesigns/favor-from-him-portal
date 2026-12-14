import type { Metadata, Viewport } from "next";
import { Lato, Playfair_Display } from "next/font/google";
import "./globals.css";

// Site fonts: "playfair-display-v2" (headings) and "lato-light" (body).
const display = Playfair_Display({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-display", display: "swap" });
const body = Lato({ subsets: ["latin"], weight: ["300", "400", "700"], variable: "--font-body", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Housing Assistance Application · Favor From Him Inc", template: "%s · Favor From Him Inc" },
  description: "Apply for housing-location support, deposit and first-month's rent help, and utility assistance from Favor From Him Inc.",
  icons: { icon: "/logo.png" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  );
}
