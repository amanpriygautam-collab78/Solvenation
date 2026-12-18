import { notFound } from "next/navigation";
import { BuilderProblemWorkspaceClient } from "@/components/BuilderProblemWorkspaceClient";
import { getMessages, getProblem } from "@/lib/api";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const problem = await getProblem(id);
  if (!problem) {
    return { title: "Problem not found — Solvenation" };
  }
  return {
    title: `My problem: ${problem.title} — Solvenation`,
  };
}

export default async function BuilderProblemWorkspacePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [problem, messages] = await Promise.all([
    getProblem(id),
    getMessages(id),
  ]);

  if (!problem) {
    notFound();
  }

  return (
    <BuilderProblemWorkspaceClient
      problem={problem}
      initialMessages={messages}
    />
  );
}
