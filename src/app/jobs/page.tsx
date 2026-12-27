import { Suspense } from "react";
import { JobsBoardClient } from "@/components/JobsBoardClient";
import { ProblemsSkeleton } from "@/components/ProblemsSkeleton";
import { getJobs } from "@/lib/api";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Local jobs with work that software could do — Solvenation",
  description:
    "Job openings in Mumbai, Thane and Navi Mumbai that ask for routine work, and what could be built to help.",
};

export default async function JobsPage({
  searchParams,
}: {
  searchParams?: Promise<{ demo?: string }>;
}) {
  const sp = searchParams ? await searchParams : undefined;
  const data = await getJobs({ demo: sp?.demo === "1" });

  return (
    <Suspense fallback={<ProblemsSkeleton />}>
      <JobsBoardClient data={data} />
    </Suspense>
  );
}
