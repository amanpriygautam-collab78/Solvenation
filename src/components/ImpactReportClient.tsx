"use client";

import Link from "next/link";
import { formatIndianNumber, formatInr } from "@/lib/format";
import type { Builder, Checker, Fixed, Funder, Problem } from "@/types";
import { Logo } from "./Logo";
import { TopicTag } from "./TopicTag";

interface ImpactReportClientProps {
  fixed: Fixed;
  problem: Problem | null;
  builder: Builder | null;
  funder: Funder | null;
  checker: Checker | null;
}

export function ImpactReportClient({
  fixed,
  problem,
  builder,
  funder,
  checker,
}: ImpactReportClientProps) {
  const builderShare = fixed.costInr - fixed.siteFeeInr;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
      {/* Top toolbar (hidden when printing) */}
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/funder"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:text-primary-hover"
        >
          <span aria-hidden="true">&larr;</span>
          <span>Back to Funder dashboard</span>
        </Link>
        <button
          type="button"
          onClick={() => window.print()}
          className="btn-chunky rounded-full border border-primary-hover bg-primary px-5 py-2 text-sm font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
        >
          Print / Save PDF
        </button>
      </div>

      {/* One-page printable sheet */}
      <article className="print-sheet rounded-[16px] border border-border bg-surface p-6 sm:p-10">
        {/* Report header */}
        <header className="flex flex-wrap items-start justify-between gap-6 border-b border-border pb-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">
              Solvenation &middot; Verified Impact Report
            </p>
            <h1 className="mt-2 font-serif text-3xl font-normal leading-tight text-text sm:text-4xl">
              {fixed.title}
            </h1>
            <div className="mt-3 flex flex-wrap items-center gap-2.5 text-sm text-text-2">
              <TopicTag topic={fixed.topic} />
              <span>
                {fixed.city}, {fixed.state}
              </span>
              <span>&middot; Confirmed fixed on {fixed.fixedAt}</span>
            </div>
          </div>
          <Logo variant="stamp" size={88} className="shrink-0" />
        </header>

        {/* Key numbers */}
        <section className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-border bg-bg p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-text-2">
              Total cost
            </p>
            <p className="mt-1 font-serif text-2xl text-money">
              {formatInr(fixed.costInr)}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-bg p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-text-2">
              Site fee (15%)
            </p>
            <p className="mt-1 font-serif text-2xl text-text">
              {formatInr(fixed.siteFeeInr)}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-bg p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-text-2">
              Time taken
            </p>
            <p className="mt-1 font-serif text-2xl text-text">
              {fixed.timeTakenDays} days
            </p>
          </div>
          <div className="rounded-xl border border-border bg-bg p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-text-2">
              People helped
            </p>
            <p className="mt-1 font-serif text-2xl text-primary">
              {formatIndianNumber(fixed.peopleHelped)}+
            </p>
          </div>
        </section>

        {/* Before and After */}
        <section className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-border bg-bg p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-text-2">
              Before
            </p>
            <p className="mt-2 text-sm leading-relaxed text-text">
              {fixed.beforeText}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-primary-tint p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-primary">
              After
            </p>
            <p className="mt-2 text-sm leading-relaxed text-text">
              {fixed.afterText}
            </p>
          </div>
        </section>

        {/* What was built & 30-day proof */}
        <section className="mt-6 space-y-3 border-t border-border pt-6">
          <h2 className="font-serif text-xl font-normal text-text">
            What was built &amp; verified
          </h2>
          {problem && (
            <p className="text-sm leading-relaxed text-text">
              <strong>Software shipped:</strong> {problem.oneLineIdea}.{" "}
              {problem.brief.fullPlan}
            </p>
          )}
          <p className="text-sm leading-relaxed text-text-2">
            <strong>30-day live proof:</strong> {fixed.proofSummary}
          </p>
          <p className="text-xs text-text-2">
            Payment breakdown: {formatInr(builderShare)} paid to builder step by
            step + {formatInr(fixed.siteFeeInr)} Solvenation site fee (15%).
          </p>
        </section>

        {/* Sources */}
        {problem && problem.sources.length > 0 && (
          <section className="mt-6 border-t border-border pt-6">
            <h2 className="font-serif text-xl font-normal text-text">
              Original public sources
            </h2>
            <ol className="mt-2.5 space-y-1.5 text-sm text-text-2">
              {problem.sources.map((src, i) => (
                <li key={src.id}>
                  <span className="font-semibold text-text">{i + 1}.</span>{" "}
                  [{src.type}] {src.title} — {src.publisher} ({src.date})
                </li>
              ))}
            </ol>
          </section>
        )}

        {/* Credits */}
        <footer className="mt-6 grid gap-4 border-t border-border pt-6 text-sm sm:grid-cols-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-text-2">
              Funded by
            </p>
            <p className="mt-1 font-semibold text-text">
              {funder ? (
                <Link
                  href={`/funders/${funder.id}`}
                  className="hover:text-primary"
                >
                  {funder.name}
                </Link>
              ) : (
                "Local funder"
              )}
            </p>
            {funder && (
              <p className="text-xs text-text-2">
                {funder.kind} &middot; {funder.city}
              </p>
            )}
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-text-2">
              Built by
            </p>
            <p className="mt-1 font-semibold text-text">
              {builder ? (
                <Link
                  href={`/profile/${builder.id}`}
                  className="hover:text-primary"
                >
                  {builder.name}
                </Link>
              ) : (
                "Local builder"
              )}
            </p>
            {builder && (
              <p className="text-xs text-text-2">
                {builder.level} &middot; {builder.city}
              </p>
            )}
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-text-2">
              Verified by local checker
            </p>
            <p className="mt-1 font-semibold text-text">
              {checker?.name ?? "Independent local checker"}
            </p>
            {checker && (
              <p className="text-xs text-text-2">
                {checker.city} &middot; {checker.accuracyPercent}% accuracy
              </p>
            )}
          </div>
        </footer>
      </article>
    </div>
  );
}
