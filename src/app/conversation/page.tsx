import type { Metadata } from "next";
import { ConversationCoach } from "@/components/speaking/ConversationCoach";

export const metadata: Metadata = {
  title: "Conversation — Melobi",
  description: "Practise a short conversation out loud and get your sounds, content and fluency scored.",
};

// The shell is static; the situations, the recording and the scoring live in the browser.
export default function ConversationPage() {
  return <ConversationCoach />;
}
