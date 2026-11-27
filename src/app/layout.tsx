import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Instrument_Sans } from "next/font/google";
import "./globals.css";

const display = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-bricolage",
  display: "swap",
});

const sans = Instrument_Sans({
  subsets: ["latin"],
  variable: "--font-instrument",
  display: "swap",
});

const owner = process.env.OWNER_NAME?.trim() || "Satine Liotaud";

export const metadata: Metadata = {
  title: { default: `Job Hunter Agent for ${owner}`, template: `%s | Job Hunter Agent` },
  description: "Collects job offers from five French job sites, scores them against a CV with Gemini and prepares applications.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#070b1c",
  colorScheme: "dark",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable}`}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
