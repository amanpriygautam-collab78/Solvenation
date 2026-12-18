"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { formatInr } from "@/lib/format";
import type { Badge, Builder, Fixed, Payment, Problem } from "@/types";
import { useAppState } from "./AppStateProvider";
import { Buddy } from "./Buddy";
import {
  getBuilderLevel,
  GrowingLeaf,
  LEVEL_DESCRIPTIONS,
} from "./GrowingLeaf";
import { Logo } from "./Logo";
import { StatusPill } from "./StatusPill";
import { TopicTag } from "./TopicTag";

type DashboardTab = "taken" | "waiting" | "done" | "portfolio";

interface BuilderDashboardClientProps {
  builder: Builder;
  problems: Problem[];
  fixedList: Fixed[];
  badges: Badge[];
  payments: Payment[];
}

function getNextLevelTarget(fixedCount: number): {
  nextName: string | null;
  target: number;
  progressPercent: number;
} {
  if (fixedCount >= 6) {
    return { nextName: null, target: 6, progressPercent: 100 };
  }
  if (fixedCount >= 3) {
    return {
      nextName: "Grove",
      target: 6,
      progressPercent: Math.round((fixedCount / 6) * 100),
    };
  }
  if (fixedCount >= 1) {
    return {
      nextName: "Tree",
      target: 3,
      progressPercent: Math.round((fixedCount / 3) * 100),
    };
  }
  return {
    nextName: "Sapling",
    target: 1,
    progressPercent: 12,
  };
}

export function BuilderDashboardClient({
  builder,
  problems,
  fixedList,
  badges,
  payments,
}: BuilderDashboardClientProps) {
  const { account } = useAppState();
  const [activeTab, setActiveTab] = useState<DashboardTab>("taken");

  // Combine demo account display name if present, while keeping rich sample builder stats
  const displayName = account?.roles.includes("Builder")
    ? account.name
    : builder.name;
  const fixedCount = Math.max(builder.fixedCount, account?.fixedCount ?? 0);
  const streakWeeks = Math.max(builder.streakWeeks, account?.streakWeeks ?? 0);
  const level = getBuilderLevel(fixedCount);
  const nextLevel = getNextLevelTarget(fixedCount);

  // Split problems for the 3 work tabs
  const takenUpProblems = useMemo(
    () => problems.filter((p) => p.status === "In progress"),
    [problems],
  );

  // Show one sample step waiting for approval on prob-07 (or any submitted step)
  const waitingProblems = useMemo(
    () =>
      problems.filter(
        (p) =>
          p.id === "prob-07" ||
          p.steps.some((s) => s.status === "submitted"),
      ),
    [problems],
  );

  const doneProblems = useMemo(
    () => problems.filter((p) => p.status === "Fixed"),
    [problems],
  );

  // Plain-language earnings summary (SERIOUS ZONE: calm, transparent 15% site fee)
  const earnings = useMemo(() => {
    const releasedPayments = payments.filter((p) => p.status === "released");
    const heldPayments = payments.filter((p) => p.status === "held");

    const releasedToBuilder = releasedPayments.reduce(
      (sum, p) => sum + p.builderAmountInr,
      0,
    );
    const waitingForApproval = heldPayments.reduce(
      (sum, p) => sum + p.builderAmountInr,
      0,
    );
    const totalSiteFee = payments.reduce((sum, p) => sum + p.siteFeeInr, 0);

    return { releasedToBuilder, waitingForApproval, totalSiteFee };
  }, [payments]);

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 sm:py-12">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex rounded-full bg-primary-tint px-3 py-1 text-xs font-semibold text-primary">
            Builder workspace
          </span>
          <h1 className="mt-3 font-serif text-4xl font-normal tracking-tight text-text">
            Hi, {displayName}
          </h1>
          <p className="mt-1 text-base text-text-2">
            Track your active problems, submit step proof, and see your verified
            growth.
          </p>
        </div>

        <Link
          href="/problems?needsBuilder=1"
          className="btn-chunky rounded-full border border-primary-hover bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary hover:bg-primary-hover"
        >
          Find a problem to take up
        </Link>
      </div>

      {/* Top Grid: Level / Streak / Badges + SERIOUS ZONE Earnings */}
      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        {/* Level, progress to next level, streak & badges */}
        <section className="rounded-[16px] border border-border bg-surface p-6">
          <div className="grid gap-6 sm:grid-cols-[auto_1fr] sm:items-center">
            <div className="flex flex-col items-center rounded-2xl border border-border bg-bg p-4">
              <GrowingLeaf level={level} size={108} />
              <span className="mt-1 font-serif text-xl text-text">{level}</span>
            </div>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-sticker-marigold px-3 py-1 text-xs font-bold text-on-sticker">
                  {streakWeeks} weeks of updates in a row
                </span>
                <span className="text-xs font-semibold text-text-2">
                  {fixedCount} confirmed {fixedCount === 1 ? "fix" : "fixes"}
                </span>
              </div>

              <p className="text-sm text-text-2">{LEVEL_DESCRIPTIONS[level]}</p>

              {/* Progress bar to next level */}
              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-text">
                  <span>
                    {nextLevel.nextName
                      ? `Progress to ${nextLevel.nextName}`
                      : "Top level reached (Grove)"}
                  </span>
                  <span>
                    {fixedCount} / {nextLevel.target} fixes
                  </span>
                </div>
                <div className="mt-1.5 h-3 w-full overflow-hidden rounded-full border border-border bg-sunken">
                  <div
                    style={{ width: `${nextLevel.progressPercent}%` }}
                    className="h-full rounded-full bg-primary transition-[width] duration-500 ease-out motion-reduce:transition-none"
                  />
                </div>
                <p className="mt-1.5 text-xs text-text-2">
                  Levels and badges come only from verified outcomes (approved
                  steps and confirmed fixes) — never from clicks or posts.
                </p>
              </div>
            </div>
          </div>

          {/* Badges shelf */}
          <div className="mt-6 border-t border-border pt-5">
            <p className="text-xs font-bold uppercase tracking-wider text-text-2">
              Badges
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {badges.map((badge) => {
                const earned = builder.badges.includes(badge.id);
                return (
                  <span
                    key={badge.id}
                    title={badge.description}
                    className={[
                      "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold",
                      earned
                        ? "border-primary bg-primary-tint text-primary"
                        : "border-border bg-bg text-text-2 opacity-60",
                    ].join(" ")}
                  >
                    <span>{earned ? "✓" : "○"}</span>
                    <span>{badge.label}</span>
                  </span>
                );
              })}
            </div>
          </div>
        </section>

        {/* SERIOUS ZONE: Calm earnings summary (no Buddy, no confetti, no tilt) */}
        <section
          aria-label="Earnings summary"
          className="flex flex-col justify-between rounded-[16px] border border-border bg-surface p-6"
        >
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-text-2">
              Earnings summary
            </p>
            <p className="mt-1 text-sm text-text-2">
              Plain-language breakdown of payments to you after the 15% site
              fee.
            </p>

            <div className="mt-5 space-y-3">
              <div className="flex items-center justify-between rounded-xl border border-border bg-bg px-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-text">
                    Released to you
                  </p>
                  <p className="text-xs text-text-2">
                    From approved steps and confirmed fixes
                  </p>
                </div>
                <span className="font-serif text-2xl text-primary">
                  {formatInr(earnings.releasedToBuilder)}
                </span>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-border bg-bg px-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-text">
                    Waiting for approval
                  </p>
                  <p className="text-xs text-text-2">
                    Held safely until the work is approved
                  </p>
                </div>
                <span className="font-serif text-2xl text-money">
                  {formatInr(earnings.waitingForApproval)}
                </span>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-border bg-bg px-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-text">
                    Site fee (15%)
                  </p>
                  <p className="text-xs text-text-2">
                    Shown clearly on every step payment
                  </p>
                </div>
                <span className="text-base font-semibold text-text-2">
                  {formatInr(earnings.totalSiteFee)}
                </span>
              </div>
            </div>
          </div>

          <p className="mt-4 text-xs leading-relaxed text-text-2">
            The last 20–30% of every problem is held safely until the software
            runs 30 days with real users.
          </p>
        </section>
      </div>

      {/* Tabs: Taken up, Waiting for approval, Done, Portfolio */}
      <section className="space-y-5">
        <div
          role="tablist"
          aria-label="Builder work tabs"
          className="flex flex-wrap gap-2 border-b border-border pb-3"
        >
          {[
            { id: "taken" as const, label: "Taken up", count: takenUpProblems.length },
            {
              id: "waiting" as const,
              label: "Waiting for approval",
              count: waitingProblems.length,
            },
            { id: "done" as const, label: "Done", count: doneProblems.length },
            {
              id: "portfolio" as const,
              label: "Portfolio",
              count: fixedList.length,
            },
          ].map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={[
                  "inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition-colors cursor-pointer",
                  active
                    ? "border-primary bg-primary text-on-primary"
                    : "border-border bg-surface text-text-2 hover:text-text",
                ].join(" ")}
              >
                <span>{tab.label}</span>
                <span
                  className={[
                    "rounded-full px-2 py-0.5 text-xs font-bold",
                    active
                      ? "bg-surface text-text"
                      : "bg-sunken text-text-2",
                  ].join(" ")}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: Taken up */}
        {activeTab === "taken" && (
          <div className="grid gap-5 md:grid-cols-2">
            {takenUpProblems.length === 0 ? (
              <div className="col-span-full flex flex-col items-center rounded-[16px] border border-border bg-surface p-10 text-center">
                <Buddy mood="sleepy" size={110} />
                <p className="mt-3 font-serif text-xl text-text">
                  No active problems right now.
                </p>
                <Link
                  href="/problems?needsBuilder=1"
                  className="btn-chunky mt-4 rounded-full border border-primary-hover bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary"
                >
                  Browse open problems
                </Link>
              </div>
            ) : (
              takenUpProblems.map((problem, idx) => {
                const daysLeft = idx === 0 ? 18 : 24;
                const approvedSteps = problem.steps.filter(
                  (s) => s.status === "approved",
                ).length;

                return (
                  <article
                    key={problem.id}
                    className="flex flex-col rounded-[16px] border border-border bg-surface p-6"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <TopicTag topic={problem.topic} />
                        <StatusPill status={problem.status} />
                      </div>
                      <span className="rounded-full bg-sticker-marigold px-3 py-0.5 text-xs font-bold text-on-sticker">
                        {daysLeft} days left
                      </span>
                    </div>

                    <h2 className="mt-3 font-serif text-2xl font-normal text-text">
                      {problem.title}
                    </h2>
                    <p className="mt-1.5 text-sm text-text-2">
                      {problem.city}, {problem.state} &middot;{" "}
                      {problem.oneLineIdea}
                    </p>

                    <div className="mt-4 flex items-center justify-between rounded-xl border border-border bg-bg px-4 py-3 text-sm">
                      <span className="text-text-2">
                        Steps approved:{" "}
                        <strong className="text-text">
                          {approvedSteps} of {problem.steps.length}
                        </strong>
                      </span>
                      <span className="font-semibold text-money">
                        {formatInr(problem.fundingAmount)}
                      </span>
                    </div>

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs text-text-2">
                        Post an update to reset your 30-day timer
                      </span>
                      <Link
                        href={`/builder/problems/${problem.id}`}
                        className="btn-chunky rounded-full border border-primary-hover bg-primary px-5 py-2 text-sm font-semibold text-on-primary hover:bg-primary-hover"
                      >
                        Open my problem
                      </Link>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        )}

        {/* TAB 2: Waiting for approval */}
        {activeTab === "waiting" && (
          <div className="grid gap-5 md:grid-cols-2">
            {waitingProblems.map((problem) => (
              <article
                key={problem.id}
                className="flex flex-col rounded-[16px] border border-border bg-surface p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <TopicTag topic={problem.topic} />
                  <span className="rounded-full bg-primary-tint px-3 py-0.5 text-xs font-bold text-primary">
                    Funder review: 5 days left (of 7)
                  </span>
                </div>
                <h2 className="mt-3 font-serif text-2xl font-normal text-text">
                  {problem.title}
                </h2>
                <p className="mt-1.5 text-sm text-text-2">
                  Step 2 proof submitted. Waiting for {problem.whoPays} to
                  approve or ask for changes.
                </p>
                <div className="mt-5 flex justify-end">
                  <Link
                    href={`/builder/problems/${problem.id}`}
                    className="btn-chunky rounded-full border border-primary-hover bg-primary px-5 py-2 text-sm font-semibold text-on-primary hover:bg-primary-hover"
                  >
                    View submission &amp; demo review
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}

        {/* TAB 3: Done */}
        {activeTab === "done" && (
          <div className="grid gap-5 md:grid-cols-2">
            {doneProblems.map((problem) => (
              <article
                key={problem.id}
                className="flex flex-col rounded-[16px] border border-border bg-surface p-6"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <TopicTag topic={problem.topic} />
                  <StatusPill status="Fixed" />
                  <span className="text-xs font-medium text-text-2">
                    {problem.city}
                  </span>
                </div>
                <h2 className="mt-3 font-serif text-2xl font-normal text-text">
                  {problem.title}
                </h2>
                <p className="mt-1.5 text-sm text-text-2">
                  All {problem.steps.length} steps approved and verified across
                  a 30-day live run.
                </p>
                <div className="mt-5 flex items-center justify-between border-t border-border pt-4 text-sm">
                  <span className="font-semibold text-money">
                    {formatInr(problem.fundingAmount)}
                  </span>
                  <Link
                    href={`/builder/problems/${problem.id}`}
                    className="font-semibold text-primary underline decoration-border-strong underline-offset-4 hover:text-primary-hover"
                  >
                    View completed steps
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}

        {/* TAB 4: Auto-generated Portfolio view */}
        {activeTab === "portfolio" && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-border bg-surface p-5">
              <div>
                <h2 className="font-serif text-2xl font-normal text-text">
                  Verified Builder Portfolio
                </h2>
                <p className="mt-1 text-sm text-text-2">
                  Automatically generated from confirmed fixes that ran 30 days
                  with real users.
                </p>
              </div>
              <Link
                href="/profile/me"
                className="rounded-full border border-border bg-bg px-4 py-2 text-sm font-semibold text-text hover:bg-sunken"
              >
                Open public profile
              </Link>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              {fixedList.map((fix) => (
                <article
                  key={fix.id}
                  className="flex flex-col rounded-[16px] border border-border bg-surface p-6"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <TopicTag topic={fix.topic} />
                        <StatusPill status="Fixed" />
                      </div>
                      <h3 className="mt-2.5 font-serif text-2xl font-normal text-text">
                        {fix.title}
                      </h3>
                      <p className="mt-1 text-xs font-medium text-text-2">
                        {fix.city}, {fix.state} &middot; Fixed {fix.fixedAt}
                      </p>
                    </div>
                    <Logo
                      variant="stamp"
                      size={68}
                      className="hidden shrink-0 sm:inline-flex"
                    />
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-border bg-bg p-3.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-text-2">
                        Before
                      </p>
                      <p className="mt-1 text-sm text-text">{fix.beforeText}</p>
                    </div>
                    <div className="rounded-xl border border-border bg-primary-tint p-3.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-primary">
                        After
                      </p>
                      <p className="mt-1 text-sm text-text">{fix.afterText}</p>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3.5 text-xs text-text-2">
                    <span>
                      People helped:{" "}
                      <strong className="text-text">
                        {fix.peopleHelped.toLocaleString("en-IN")}+
                      </strong>
                    </span>
                    <span>
                      Time taken:{" "}
                      <strong className="text-text">
                        {fix.timeTakenDays} days
                      </strong>
                    </span>
                    <span>
                      Total cost:{" "}
                      <strong className="text-money">
                        {formatInr(fix.costInr)}
                      </strong>{" "}
                      (15% fee: {formatInr(fix.siteFeeInr)})
                    </span>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
