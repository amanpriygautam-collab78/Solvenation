import { Suspense } from "react";
import { DevDiagnosticsBanner } from "@/components/DevDiagnosticsBanner";
import { ProblemsBoardClient } from "@/components/ProblemsBoardClient";
import { ProblemsSkeleton } from "@/components/ProblemsSkeleton";
import { getProblems, loadLiveProblemsDetailed } from "@/lib/api";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Problems — Solvenation",
  description:
    "Browse real local problems that software can fix, backed by public sources.",
};

export default async function ProblemsPage({
  searchParams,
}: {
  searchParams?: Promise<{ demo?: string }>;
}) {
  const sp = searchParams ? await searchParams : undefined;
  const demo = sp?.demo === "1";
  const [problems, detailed] = await Promise.all([
    getProblems(undefined, { demo }),
    loadLiveProblemsDetailed({ demo }),
  ]);

  return (
    <>
      <DevDiagnosticsBanner diagnostics={detailed.diagnostics} />
      <Suspense fallback={<ProblemsSkeleton />}>
        <ProblemsBoardClient initialProblems={problems} />
      </Suspense>
    </>
  );
}
