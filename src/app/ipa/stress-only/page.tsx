import type { Metadata } from "next";
import { WordStressPractice } from "@/components/ipa/WordStressPractice";

export const metadata: Metadata = {
  title: "Word stress practice — Melobi",
  description: "Tap the syllable with primary stress, add secondary stress only where it applies, and learn the textbook rule behind it.",
};

export default function WordStressOnlyPage() {
  return <WordStressPractice />;
}
