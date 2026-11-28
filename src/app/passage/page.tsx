import type { Metadata } from "next";
import { PassageReader } from "@/components/speaking/PassageReader";

export const metadata: Metadata = {
  title: "Read a passage — Melobi",
  description: "Read a whole passage in one take and get every sentence marked, with the sounds to fix.",
};

// The shell is static; the passage, the recording and the scoring live in the browser.
export default function PassagePage() {
  return <PassageReader />;
}
