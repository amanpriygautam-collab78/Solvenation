import { Suspense } from "react";
import { JoinFlowClient } from "@/components/JoinFlowClient";

export const metadata = {
  title: "Join — Solvenation",
  description:
    "Join Solvenation as a local builder, funder, or local checker.",
};

export default function JoinPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
          <div className="h-10 w-64 rounded-xl bg-sunken" />
        </div>
      }
    >
      <JoinFlowClient />
    </Suspense>
  );
}
