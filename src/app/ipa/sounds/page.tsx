import type { Metadata } from "next";
import { IpaPractice } from "@/components/ipa/IpaPractice";

export const metadata: Metadata = {
  title: "IPA sounds — Melobi",
  description: "Hear a word and build or write its sounds in American English IPA.",
};

export default function IpaSoundsPage() {
  return <IpaPractice />;
}
