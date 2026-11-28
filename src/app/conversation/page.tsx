import type { Metadata } from "next";
import { ConversationCoach } from "@/components/speaking/ConversationCoach";

export const metadata: Metadata = {
  title: "Chat with Melobi — Melobi",
  description: "Answer Melobi out loud in your own words and see your sounds, fluency and a more professional way to say it.",
};

// The shell is static; the situations, the recording and the scoring live in the browser.
export default function ConversationPage() {
  return <ConversationCoach />;
}
