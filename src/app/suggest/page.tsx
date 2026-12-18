import { SuggestProblemClient } from "@/components/SuggestProblemClient";

export const metadata = {
  title: "Suggest a problem — Solvenation",
  description:
    "Spot a real local problem that software can fix and submit it to the Solvenation notice board.",
};

export default function SuggestPage() {
  return <SuggestProblemClient />;
}
