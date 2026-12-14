import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

// Same fonts as the Favor From Him Wix Headless site: Plus Jakarta Sans (variable
// 200–800) for everything, Cinzel 700 for the wordmark. Bundled from Fontsource
// (SIL Open Font License, see ./fonts) so builds never depend on fonts.googleapis.com.
const body = localFont({
  src: "./fonts/PlusJakartaSans-latin-variable.woff2",
  weight: "200 800",
  variable: "--font-body",
  display: "swap",
});
const brand = localFont({ src: "./fonts/Cinzel-latin-700.woff2", weight: "700", variable: "--font-brand", display: "swap" });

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
