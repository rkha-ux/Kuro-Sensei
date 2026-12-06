import type { Metadata } from "next";
import { ReadingPractice } from "@/components/reading/ReadingPractice";

export const metadata: Metadata = {
  title: "Reading practice · ChottoBot",
  description:
    "Read a JLPT-levelled Japanese passage aloud for a pronunciation score, then answer comprehension questions.",
};

export default function ReadPage() {
  return <ReadingPractice />;
}
