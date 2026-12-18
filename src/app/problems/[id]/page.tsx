import { notFound } from "next/navigation";
import { ProblemDetailClient } from "@/components/ProblemDetailClient";
import { getProblem, getProblems } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ demo?: string }>;
}) {
  const { id } = await params;
  const sp = searchParams ? await searchParams : undefined;
  const problem = await getProblem(id, { demo: sp?.demo === "1" });
  if (!problem) {
    return { title: "Problem not found — Solvenation" };
  }
  return {
    title: `${problem.title} — Solvenation`,
    description: problem.summary,
  };
}

export default async function ProblemDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ demo?: string }>;
}) {
  const { id } = await params;
  const sp = searchParams ? await searchParams : undefined;
  const demo = sp?.demo === "1";

  const [problem, allProblems] = await Promise.all([
    getProblem(id, { demo }),
    getProblems(undefined, { demo }),
  ]);

  if (!problem) {
    notFound();
  }

  // Pick up to 3 similar problems: same topic or same city first
  const similarProblems = allProblems
    .filter((p) => p.id !== problem.id && p.status !== "Stale")
    .sort((a, b) => {
      const aScore =
        (a.topic === problem.topic ? 2 : 0) +
        (a.city === problem.city ? 1 : 0);
      const bScore =
        (b.topic === problem.topic ? 2 : 0) +
        (b.city === problem.city ? 1 : 0);
      return bScore - aScore;
    })
    .slice(0, 3);

  return (
    <ProblemDetailClient
      problem={problem}
      similarProblems={similarProblems}
    />
  );
}
