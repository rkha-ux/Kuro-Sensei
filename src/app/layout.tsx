import type { Metadata } from "next";
import { Geist, Geist_Mono, Noto_Sans_JP } from "next/font/google"; // taste-skill-ignore: mono for literal code only
import "./globals.css";

// Same faces as the landing page: Geist for text, Noto Sans JP for Japanese, a monospace for literal code only.
const sans = Geist({
  subsets: ["latin"],
  variable: "--font-geist",
  display: "swap",
});

const jp = Noto_Sans_JP({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jp",
  display: "swap",
});

const mono = Geist_Mono({ // taste-skill-ignore: literal code only (env var names in the demo notice)
  subsets: ["latin"],
  variable: "--font-geist-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "KURO · Japanese conversation tutor",
  description:
    "Practice spoken Japanese at your JLPT level. Kuro talks back, shows furigana, and explains your grammar and pronunciation mistakes in English.",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/favicon.svg", type: "image/svg+xml" },
    ],
    apple: "/apple-touch-icon.png",
  },
  manifest: "/site.webmanifest",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${sans.variable} ${jp.variable} ${mono.variable} dark`}
    >
      <body
        suppressHydrationWarning
        className="min-h-screen bg-ground text-ink antialiased selection:bg-accent/30 selection:text-ink"
      >
        {children}
      </body>
    </html>
  );
}
