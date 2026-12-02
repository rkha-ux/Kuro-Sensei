import type { Metadata } from "next";
import {
  Plus_Jakarta_Sans,
  Noto_Sans_JP,
  JetBrains_Mono,
} from "next/font/google";
import "./globals.css";

const sans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const jp = Noto_Sans_JP({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jp",
  display: "swap",
});

const mono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "KURO // Jarvis-Inspired Japanese Tutor AI",
  description:
    "Real-time, voice-interactive Japanese conversation partner with live Furigana, JLPT adaptation, anime TTS voices, and bilingual pronunciation & grammar coaching.",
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
        className="min-h-screen bg-[#090B0E] text-[#ECEAE4] antialiased selection:bg-[#2DD4BF]/25 selection:text-[#2DD4BF]"
      >
        {children}
      </body>
    </html>
  );
}
