import type { Metadata } from "next";
import { IpaPracticeChooser } from "@/components/ipa/IpaPracticeChooser";

export const metadata: Metadata = {
  title: "IPA practice — Melobi",
  description: "Choose an IPA practice: sounds, sounds with word stress, or word stress only.",
};

export default function IpaPage() {
  return <IpaPracticeChooser />;
}
