import type { Metadata } from "next";
import { Pitch } from "@/components/pitch/Pitch";

export const metadata: Metadata = {
  title: "TarangAI · Pitch",
  description: "A voice agent behind the kirana counter: customers order in their language, shopkeepers sell in theirs, and UPI collects in between.",
};

export default function PitchPage() {
  return <Pitch />;
}
