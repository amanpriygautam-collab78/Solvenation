import { notFound } from "next/navigation";
import { ImpactReportClient } from "@/components/ImpactReportClient";
import {
  getBuilder,
  getCheckers,
  getFixedList,
  getFunder,
  getProblem,
} from "@/lib/api";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ fixedId: string }>;
}) {
  const { fixedId } = await params;
  const list = await getFixedList();
  const fixed = list.find((f) => f.id === fixedId);
  if (!fixed) return { title: "Impact report not found — Solvenation" };
  return {
    title: `Impact report: ${fixed.title} — Solvenation`,
  };
}

export default async function ImpactReportPage({
  params,
}: {
  params: Promise<{ fixedId: string }>;
}) {
  const { fixedId } = await params;
  const fixedList = await getFixedList();
  const fixed = fixedList.find((f) => f.id === fixedId);

  if (!fixed) {
    notFound();
  }

  const [problem, builder, funder, checkers] = await Promise.all([
    getProblem(fixed.problemId),
    getBuilder(fixed.builderId),
    getFunder(fixed.funderId),
    getCheckers(),
  ]);

  const checker = checkers.find((c) => c.id === fixed.checkerId) ?? null;

  return (
    <ImpactReportClient
      fixed={fixed}
      problem={problem}
      builder={builder}
      funder={funder}
      checker={checker}
    />
  );
}
