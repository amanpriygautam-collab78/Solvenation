import { notFound } from "next/navigation";
import { FixedDetailClient } from "@/components/FixedDetailClient";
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
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const list = await getFixedList();
  const fixed = list.find((f) => f.id === id);
  if (!fixed) return { title: "Fixed record not found — Solvenation" };
  return {
    title: `Fixed: ${fixed.title} — Solvenation`,
  };
}

export default async function FixedDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const fixedList = await getFixedList();
  const fixed = fixedList.find((f) => f.id === id);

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
    <FixedDetailClient
      fixed={fixed}
      problem={problem}
      builder={builder}
      funder={funder}
      checker={checker}
    />
  );
}
