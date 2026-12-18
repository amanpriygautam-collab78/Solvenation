import Link from "next/link";
import { notFound } from "next/navigation";
import { StatusPill } from "@/components/StatusPill";
import { TopicTag } from "@/components/TopicTag";
import {
  getFixedList,
  getFunder,
  getFunders,
  getProblems,
} from "@/lib/api";
import { formatInr } from "@/lib/format";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const funder = await getFunder(id);
  if (!funder) return { title: "Funder not found — Solvenation" };
  return {
    title: `${funder.name} — Solvenation`,
    description: funder.about,
  };
}

export default async function FunderOrganisationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [funder, allFunders, allProblems, fixedList] = await Promise.all([
    getFunder(id),
    getFunders(),
    getProblems(),
    getFixedList(),
  ]);

  if (!funder) {
    notFound();
  }

  const fundedProblems = allProblems.filter((p) =>
    funder.fundedProblemIds.includes(p.id),
  );

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6 sm:py-12">
      <nav aria-label="Breadcrumb">
        <Link
          href="/funder"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:text-primary-hover"
        >
          <span aria-hidden="true">&larr;</span>
          <span>Back to Funder dashboard</span>
        </Link>
      </nav>

      {/* Organisation header */}
      <header className="rounded-[16px] border border-border bg-surface p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-sunken px-3 py-0.5 text-xs font-semibold text-text-2">
            {funder.kind}
          </span>
          <span className="text-sm font-medium text-text-2">
            {funder.city}, {funder.state}
          </span>
          {funder.badges.map((badge) => (
            <span
              key={badge}
              className="rounded-full bg-sticker-marigold px-2.5 py-0.5 text-xs font-bold text-on-sticker"
            >
              {badge}
            </span>
          ))}
        </div>

        <h1 className="mt-3 font-serif text-3xl font-normal tracking-tight text-text sm:text-4xl">
          {funder.name}
        </h1>
        <p className="mt-2.5 max-w-2xl text-base leading-relaxed text-text-2">
          {funder.about}
        </p>

        <div className="mt-5 flex flex-wrap gap-6 border-t border-border pt-4 text-sm text-text-2">
          <span>
            Problems backed:{" "}
            <strong className="text-text">{fundedProblems.length}</strong>
          </span>
          <span>
            Typical step approval speed:{" "}
            <strong className="text-text">
              ~{funder.avgApprovalHours} hours
            </strong>
          </span>
        </div>
      </header>

      {/* Problems funded by this organisation */}
      <section className="space-y-4">
        <h2 className="font-serif text-2xl font-normal text-text">
          Problems funded by {funder.name}
        </h2>

        <div className="grid gap-5 md:grid-cols-2">
          {fundedProblems.map((problem) => {
            const linkedFix = fixedList.find((f) => f.problemId === problem.id);

            return (
              <article
                key={problem.id}
                className="flex flex-col rounded-[16px] border border-border bg-surface p-5"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <TopicTag topic={problem.topic} />
                  <StatusPill status={problem.status} />
                  <span className="text-xs font-medium text-text-2">
                    {problem.city}
                  </span>
                </div>

                <h3 className="mt-3 font-serif text-xl font-normal text-text">
                  <Link
                    href={`/problems/${problem.id}`}
                    className="hover:text-primary"
                  >
                    {problem.title}
                  </Link>
                </h3>
                <p className="mt-1.5 text-sm text-text-2">
                  {problem.oneLineIdea}
                </p>

                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3.5 mt-4 text-sm">
                  <span className="font-semibold text-money">
                    {formatInr(problem.fundingAmount)}
                  </span>
                  <div className="flex items-center gap-3">
                    {linkedFix && (
                      <Link
                        href={`/funder/impact/${linkedFix.id}`}
                        className="text-xs font-semibold text-primary underline underline-offset-4"
                      >
                        Impact report
                      </Link>
                    )}
                    <Link
                      href={`/problems/${problem.id}`}
                      className="text-xs font-semibold text-text-2 underline underline-offset-4 hover:text-text"
                    >
                      View problem
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Other sample funder organisations */}
      <section className="border-t border-border pt-6">
        <p className="text-xs font-bold uppercase tracking-wider text-text-2">
          Other community funders
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {allFunders
            .filter((f) => f.id !== funder.id)
            .map((other) => (
              <Link
                key={other.id}
                href={`/funders/${other.id}`}
                className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3.5 py-1.5 text-sm font-medium text-text hover:bg-sunken"
              >
                <span>{other.name}</span>
                <span className="text-xs text-text-2">({other.kind})</span>
              </Link>
            ))}
        </div>
      </section>
    </div>
  );
}
