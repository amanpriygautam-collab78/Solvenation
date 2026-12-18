import { DevDiagnosticsBanner } from "@/components/DevDiagnosticsBanner";
import { HomePageContent } from "@/components/HomePageContent";
import { getProblems, getSiteStats, loadLiveProblemsDetailed } from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams?: Promise<{ demo?: string }>;
}) {
  const sp = searchParams ? await searchParams : undefined;
  const demo = sp?.demo === "1";

  const [allProblems, stats, detailed] = await Promise.all([
    getProblems(undefined, { demo }),
    getSiteStats({ demo }),
    loadLiveProblemsDetailed({ demo }),
  ]);

  // 3 most recent approved problems from public sources
  const latestProblems = allProblems.slice(0, 3);

  return (
    <>
      <DevDiagnosticsBanner diagnostics={detailed.diagnostics} />
      <HomePageContent latestProblems={latestProblems} stats={stats} />
    </>
  );
}
