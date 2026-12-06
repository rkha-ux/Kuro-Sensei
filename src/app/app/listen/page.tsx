import type { Metadata } from "next";
import { ListeningPractice } from "@/components/listening/ListeningPractice";

export const metadata: Metadata = {
  title: "Listening practice · ChottoBot",
  description:
    "Hear one line from an original anime or drama character, write down what they said, and get an accuracy score with notes on sounds, verbs and grammar.",
};

export default function ListenPage() {
  return <ListeningPractice />;
}
