import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { KuroHome } from "@/components/home/KuroHome";
import "./home.css";

// Same faces as the landing page (public/index.html): Geist for text, Geist Mono for figures.
const geist = Geist({ subsets: ["latin"], variable: "--kh-geist", display: "swap" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--kh-geist-mono", display: "swap" });

export const metadata: Metadata = {
  title: "Today · Kuro",
  description: "Your Japanese practice today: minutes spoken, recent conversations and the corrections to work on next.",
};

export default function TodayPage() {
  return (
    <div className={`${geist.variable} ${geistMono.variable}`}>
      <KuroHome />
    </div>
  );
}
