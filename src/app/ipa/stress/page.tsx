import type { Metadata } from "next";
import { StressIpaPractice } from "@/components/ipa/StressIpaPractice";

export const metadata: Metadata = {
  title: "IPA + word stress — Melobi",
  description: "Write the complete General American IPA transcription, with primary and secondary stress, and see sounds and stress scored separately.",
};

export default function StressIpaPage() {
  return <StressIpaPractice />;
}
