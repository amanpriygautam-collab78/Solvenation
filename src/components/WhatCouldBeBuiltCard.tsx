"use client";

import { formatDate } from "@/lib/formatDate";
import type {
  DetailedWhatCouldBeBuilt,
  StatementBasis,
  TaggedStatement,
} from "@/types";

function BasisChip({ basis }: { basis: StatementBasis }) {
  const isSource = basis === "from_sources";
  return (
    <span
      className={[
        "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-semibold",
        isSource
          ? "bg-primary-tint text-primary"
          : "border border-border bg-sunken text-text-2",
      ].join(" ")}
    >
      {isSource ? "From the sources" : "Our suggestion"}
    </span>
  );
}

function StatementList({ items }: { items: TaggedStatement[] }) {
  return (
    <ul className="space-y-2">
      {items.map((item, idx) => (
        <li
          key={idx}
          className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-border bg-bg p-3 text-sm leading-relaxed text-text"
        >
          <span className="min-w-0 flex-1">{item.text}</span>
          <BasisChip basis={item.basis} />
        </li>
      ))}
    </ul>
  );
}

export function WhatCouldBeBuiltCard({
  brief,
  oneLineIdea,
  checkedOnDate,
  reviewStatus,
}: {
  brief?: DetailedWhatCouldBeBuilt;
  oneLineIdea: string;
  checkedOnDate: string;
  reviewStatus?: "auto" | "human_checked";
}) {
  const checkedLabel = formatDate(checkedOnDate);
  const isAuto = reviewStatus === "auto";

  if (!brief) {
    return (
      <section className="rounded-[16px] border border-border bg-surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif text-2xl font-normal text-text">
            What could be built
          </h2>
          <span className="text-xs text-text-2">
            {isAuto
              ? `Auto-published on ${checkedLabel} from public sources. Not yet checked by a person.`
              : `Checked by a person on ${checkedLabel}`}
          </span>
        </div>
        <p className="mt-3 text-base font-medium text-text">{oneLineIdea}</p>
        <p className="mt-2 text-sm text-text-2">
          Detailed build breakdown has not been generated for this card yet.
        </p>
      </section>
    );
  }

  const confidenceStyle =
    brief.confidence === "high"
      ? "bg-primary-tint text-primary"
      : brief.confidence === "medium"
        ? "bg-sticker-marigold text-on-sticker"
        : "border border-border bg-sunken text-text-2";

  return (
    <section className="rounded-[16px] border border-border bg-surface p-6 space-y-5">
      {/* Header */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif text-2xl font-normal text-text">
            What could be built: {brief.solutionName}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={[
                "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize",
                confidenceStyle,
              ].join(" ")}
            >
              Confidence: {brief.confidence}
            </span>
            <span className="inline-flex items-center rounded-full border border-border bg-bg px-2.5 py-0.5 text-xs font-semibold text-text-2">
              {brief.effortWeeks}
            </span>
          </div>
        </div>
        <p className="text-xs text-text-2">
          {isAuto ? (
            <>
              Auto-published on{" "}
              <strong className="font-medium text-text">{checkedLabel}</strong>{" "}
              from public sources. Not yet checked by a person.
            </>
          ) : (
            <>
              AI-drafted, checked by a person on{" "}
              <strong className="font-medium text-text">{checkedLabel}</strong>.
            </>
          )}{" "}
          Every line below is marked as{" "}
          <strong className="font-medium text-primary">From the sources</strong>{" "}
          or <strong className="font-medium text-text">Our suggestion</strong>.
        </p>
      </div>

      {/* Collapsible sections (calm, semantic HTML <details>) */}
      <div className="space-y-3">
        {/* 1. What it is & Who uses it (open by default) */}
        <details
          open
          className="rounded-xl border border-border bg-surface open:pb-4"
        >
          <summary className="cursor-pointer select-none px-4 py-3 text-sm font-semibold text-text hover:bg-sunken/60 rounded-xl">
            What it is &amp; who uses it
          </summary>
          <div className="space-y-4 px-4 pt-2">
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-text-2">
                What it is
              </p>
              <StatementList items={brief.whatItIs} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-text-2">
                  Affected people
                </p>
                <StatementList items={brief.whoUsesIt.affectedPeople} />
              </div>
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-text-2">
                  Operators
                </p>
                <StatementList items={brief.whoUsesIt.operators} />
              </div>
            </div>
          </div>
        </details>

        {/* 2. Key features & How it works */}
        <details className="rounded-xl border border-border bg-surface open:pb-4">
          <summary className="cursor-pointer select-none px-4 py-3 text-sm font-semibold text-text hover:bg-sunken/60 rounded-xl">
            Key features ({brief.keyFeatures.length}) &amp; how it works (
            {brief.howItWorks.length} steps)
          </summary>
          <div className="space-y-4 px-4 pt-2">
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-text-2">
                Key features
              </p>
              <StatementList items={brief.keyFeatures} />
            </div>
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-text-2">
                How it works
              </p>
              <ol className="space-y-2">
                {brief.howItWorks.map((s) => (
                  <li
                    key={s.step}
                    className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-border bg-bg p-3 text-sm text-text"
                  >
                    <span className="min-w-0 flex-1">
                      <strong className="mr-1.5 font-semibold text-primary">
                        {s.step}.
                      </strong>
                      {s.text}
                    </span>
                    <BasisChip basis={s.basis} />
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </details>

        {/* 3. Data needed & Suggested tools */}
        <details className="rounded-xl border border-border bg-surface open:pb-4">
          <summary className="cursor-pointer select-none px-4 py-3 text-sm font-semibold text-text hover:bg-sunken/60 rounded-xl">
            Data needed &amp; suggested free tools
          </summary>
          <div className="space-y-4 px-4 pt-2">
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-text-2">
                Public data needed
              </p>
              <StatementList items={brief.dataNeeded} />
            </div>
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-text-2">
                Suggested stack (free tools)
              </p>
              <StatementList items={brief.suggestedStack} />
            </div>
          </div>
        </details>

        {/* 4. First version scope & Risks */}
        <details className="rounded-xl border border-border bg-surface open:pb-4">
          <summary className="cursor-pointer select-none px-4 py-3 text-sm font-semibold text-text hover:bg-sunken/60 rounded-xl">
            First version scope ({brief.firstVersionScope.targetWeeks}) &amp;
            risks
          </summary>
          <div className="space-y-4 px-4 pt-2">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-primary">
                  In v1
                </p>
                <StatementList items={brief.firstVersionScope.inV1} />
              </div>
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-text-2">
                  Out of v1
                </p>
                <StatementList items={brief.firstVersionScope.outOfV1} />
              </div>
            </div>
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-text-2">
                Risks &amp; limits
              </p>
              <div className="space-y-2">
                {(
                  [
                    ["Privacy", brief.risksAndLimits.privacy],
                    ["Adoption", brief.risksAndLimits.adoption],
                    ["Accuracy", brief.risksAndLimits.accuracy],
                  ] as const
                ).map(([label, item]) => (
                  <div
                    key={label}
                    className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-border bg-bg p-3 text-sm text-text"
                  >
                    <span className="min-w-0 flex-1">
                      <strong className="mr-1.5 font-semibold">{label}:</strong>
                      {item.text}
                    </span>
                    <BasisChip basis={item.basis} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </details>

        {/* 5. Existing tools, Success measures & Assumptions */}
        <details className="rounded-xl border border-border bg-surface open:pb-4">
          <summary className="cursor-pointer select-none px-4 py-3 text-sm font-semibold text-text hover:bg-sunken/60 rounded-xl">
            Existing tools, success measures &amp; assumptions
          </summary>
          <div className="space-y-4 px-4 pt-2">
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-text-2">
                Existing tools &amp; gap (from already-fixed check)
              </p>
              <StatementList items={brief.existingTools} />
            </div>
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-text-2">
                Success measures (tied to what counts as fixed)
              </p>
              <StatementList items={brief.successMeasures} />
            </div>
            {brief.assumptions.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-text-2">
                  Assumptions
                </p>
                <StatementList items={brief.assumptions} />
              </div>
            )}
          </div>
        </details>
      </div>
    </section>
  );
}
