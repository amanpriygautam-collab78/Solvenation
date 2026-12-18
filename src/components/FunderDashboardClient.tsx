"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { formatInr } from "@/lib/format";
import type {
  Builder,
  BuilderApplication,
  Fixed,
  Funder,
  InSiteMessage,
  Payment,
  Problem,
} from "@/types";
import { useAppState } from "./AppStateProvider";
import { MoneyGuardBanner } from "./MoneyGuardBanner";
import { SelectionWorkspace } from "./SelectionWorkspace";
import { StatusPill } from "./StatusPill";
import { TopicTag } from "./TopicTag";

type FunderTab = "overview" | "approvals" | "fund" | "builders" | "receipts";

interface PendingApprovalItem {
  id: string;
  problemId: string;
  problemTitle: string;
  city: string;
  stepTitle: string;
  stepAmountInr: number;
  builderName: string;
  builderId: string;
  deadlineDays: number;
  liveLink: string;
  videoLink: string;
  metrics: { users: string; handled: string; timeSaved: string };
  notes: string;
  state: "waiting" | "approved" | "changes_asked" | "disagreement";
}

interface FunderDashboardClientProps {
  funder: Funder;
  allFunders: Funder[];
  problems: Problem[];
  builders: Builder[];
  fixedList: Fixed[];
  initialPayments: Payment[];
  initialApplications: BuilderApplication[];
  initialMessages: InSiteMessage[];
}

export function FunderDashboardClient({
  funder,
  allFunders,
  problems,
  fixedList,
  initialPayments,
  initialApplications,
  initialMessages,
}: FunderDashboardClientProps) {
  const { showToast } = useAppState();
  const [activeTab, setActiveTab] = useState<FunderTab>("overview");
  const [payments, setPayments] = useState<Payment[]>(initialPayments);

  // Pending step approvals (calm serious zone)
  const [approvals, setApprovals] = useState<PendingApprovalItem[]>([
    {
      id: "appr-01",
      problemId: "prob-03",
      problemTitle: "Garbage trucks skip lanes and residents cannot prove it",
      city: "Nashik",
      stepTitle: "Step 2: Ward supervisor dashboard",
      stepAmountInr: 65000,
      builderName: "Meera Kulkarni",
      builderId: "builder-01",
      deadlineDays: 5,
      liveLink: "https://example.com/nashik-ward-dashboard",
      videoLink: "https://example.com/nashik-step2-walkthrough",
      metrics: {
        users: "2 ward supervisors + 38 residents",
        handled: "114 lane photos logged",
        timeSaved: "4 hrs/week on route follow-ups",
      },
      notes:
        "Supervisor dashboard groups missed lanes by morning route and lets contractors upload clearance photos under 250 KB.",
      state: "waiting",
    },
    {
      id: "appr-02",
      problemId: "prob-07",
      problemTitle: "Water supply timings change without notice",
      city: "Kolhapur",
      stepTitle: "Step 2: Marathi SMS and WhatsApp zone alerts",
      stepAmountInr: 40000,
      builderName: "Rohan Deshmukh",
      builderId: "builder-02",
      deadlineDays: 6,
      liveLink: "https://example.com/kolhapur-water-alerts",
      videoLink: "https://example.com/kolhapur-step2-video",
      metrics: {
        users: "190 subscribed households",
        handled: "14 timing change notices sent",
        timeSaved: "Alerts delivered within 90 seconds",
      },
      notes:
        "Tested across 3 Kolhapur wards on both smartphones and basic SMS handsets in Marathi.",
      state: "waiting",
    },
  ]);

  const [reviewComments, setReviewComments] = useState<Record<string, string>>(
    {},
  );
  const [disagreementOpenId, setDisagreementOpenId] = useState<string | null>(
    null,
  );
  const [disagreementReason, setDisagreementReason] = useState("");
  const [recentApprovalBanner, setRecentApprovalBanner] = useState<
    string | null
  >(null);

  // Fund flow state
  const openProblems = useMemo(
    () => problems.filter((p) => p.status !== "Fixed"),
    [problems],
  );
  const [fundProblemId, setFundProblemId] = useState(
    openProblems[0]?.id ?? "prob-04",
  );
  const selectedFundProblem =
    openProblems.find((p) => p.id === fundProblemId) ?? openProblems[0];
  const [fundMode, setFundMode] = useState<"full" | "partial">("full");
  const [partialAmount, setPartialAmount] = useState(30000);
  const [allowGroupFunding, setAllowGroupFunding] = useState(true);
  const [confirmedChecklist, setConfirmedChecklist] = useState(false);
  const [fundSuccessMsg, setFundSuccessMsg] = useState<string | null>(null);

  // Matchable problem for Scorecard & Shortlist tab
  const matchableProblem =
    problems.find((p) => p.id === "prob-05") ?? openProblems[0];

  // Printable receipt modal state
  const [activeReceipt, setActiveReceipt] = useState<Payment | null>(null);

  // Money metrics (SERIOUS ZONE: exact numbers, calm layout)
  const moneyStats = useMemo(() => {
    const released = payments
      .filter((p) => p.status === "released")
      .reduce((sum, p) => sum + p.grossAmountInr, 0);
    const held = payments
      .filter((p) => p.status === "held")
      .reduce((sum, p) => sum + p.grossAmountInr, 0);
    const putIn = released + held;
    const waitingCount = approvals.filter((a) => a.state === "waiting").length;
    return { putIn, released, held, waitingCount };
  }, [payments, approvals]);

  const fundedProblems = useMemo(
    () =>
      problems.filter(
        (p) =>
          funder.fundedProblemIds.includes(p.id) ||
          p.status === "Funded" ||
          p.status === "Fixed",
      ),
    [problems, funder.fundedProblemIds],
  );

  // Fund breakdown math
  const contributionAmount =
    fundMode === "full"
      ? selectedFundProblem.fundingAmount
      : Math.max(1000, Math.round(Number(partialAmount) || 0));
  const fundSiteFee = Math.round(contributionAmount * 0.15);
  const fundBuilderShare = contributionAmount - fundSiteFee;

  const handleApproveStep = (item: PendingApprovalItem) => {
    setApprovals((prev) =>
      prev.map((a) => (a.id === item.id ? { ...a, state: "approved" } : a)),
    );
    const fee = Math.round(item.stepAmountInr * 0.15);
    setPayments((prev) => [
      {
        id: `pay-${Date.now()}`,
        problemId: item.problemId,
        stepId: item.id,
        funderId: funder.id,
        builderId: item.builderId,
        grossAmountInr: item.stepAmountInr,
        siteFeeInr: fee,
        builderAmountInr: item.stepAmountInr - fee,
        status: "released",
        updatedAt: new Date().toISOString().slice(0, 10),
      },
      ...prev,
    ]);
    setRecentApprovalBanner(
      `Step done. Nice work. ${formatInr(item.stepAmountInr - fee)} released to ${item.builderName} (15% site fee: ${formatInr(fee)}).`,
    );
    showToast("Step done. Nice work. Payment released (demo).");
  };

  const handleAskChanges = (item: PendingApprovalItem) => {
    const comment = reviewComments[item.id]?.trim();
    if (!comment) {
      showToast("Add a short comment explaining what needs to change.");
      return;
    }
    setApprovals((prev) =>
      prev.map((a) =>
        a.id === item.id ? { ...a, state: "changes_asked" } : a,
      ),
    );
    showToast("Change request sent to the builder (demo).");
  };

  const handleOpenDisagreement = (
    e: React.FormEvent,
    item: PendingApprovalItem,
  ) => {
    e.preventDefault();
    if (!disagreementReason.trim()) return;
    setApprovals((prev) =>
      prev.map((a) => (a.id === item.id ? { ...a, state: "disagreement" } : a)),
    );
    try {
      const existing = JSON.parse(
        window.localStorage.getItem("solvenation_demo_disagreements") || "[]",
      );
      existing.unshift({
        id: `dis-${Date.now()}`,
        problemId: item.problemId,
        problemTitle: item.problemTitle,
        stepTitle: item.stepTitle,
        reason: disagreementReason.trim(),
        date: new Date().toISOString().slice(0, 10),
      });
      window.localStorage.setItem(
        "solvenation_demo_disagreements",
        JSON.stringify(existing),
      );
    } catch {
      // Ignore storage access errors
    }
    setDisagreementOpenId(null);
    setDisagreementReason("");
    showToast("Disagreement opened and sent to the admin queue (demo).");
  };

  const handleFundSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmedChecklist) {
      showToast('Please confirm the "What counts as fixed" checklist first.');
      return;
    }
    const newPayment: Payment = {
      id: `pay-demo-${Date.now()}`,
      problemId: selectedFundProblem.id,
      stepId: "funding-deposit",
      funderId: funder.id,
      builderId: selectedFundProblem.builderId ?? "unassigned",
      grossAmountInr: contributionAmount,
      siteFeeInr: fundSiteFee,
      builderAmountInr: fundBuilderShare,
      status: "held",
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    setPayments((prev) => [newPayment, ...prev]);
    setFundSuccessMsg(
      `Thank you — ${formatInr(contributionAmount)} is now held safely for "${selectedFundProblem.title}" (demo only; no real payment was charged).`,
    );
    setConfirmedChecklist(false);
    showToast("Demo only — funding recorded and receipt added.");
  };

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 sm:py-12">
      {/* Header */}
      <div className="no-print flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex rounded-full border border-border bg-sunken px-3 py-1 text-xs font-semibold text-text-2">
            Funder workspace &middot; Calm money view (demo)
          </span>
          <h1 className="mt-3 font-serif text-4xl font-normal tracking-tight text-text">
            {funder.name}
          </h1>
          <p className="mt-1 text-base text-text-2">
            {funder.kind} in {funder.city}, {funder.state} &middot;{" "}
            <Link
              href={`/funders/${funder.id}`}
              className="font-semibold text-primary underline decoration-border-strong underline-offset-4 hover:text-primary-hover"
            >
              View public organisation page
            </Link>
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab("fund")}
          className="btn-chunky rounded-full border border-primary-hover bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
        >
          Fund a problem
        </button>
      </div>

      {/* SERIOUS ZONE: Calm 4-metric money overview */}
      <section
        aria-label="Funding totals"
        className="no-print grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="rounded-[16px] border border-border bg-surface p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-text-2">
            Money put in
          </p>
          <p className="mt-2 font-serif text-3xl text-text">
            {formatInr(moneyStats.putIn)}
          </p>
          <p className="mt-1 text-xs text-text-2">
            Across funded local problems
          </p>
        </div>

        <div className="rounded-[16px] border border-border bg-surface p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-text-2">
            Money released
          </p>
          <p className="mt-2 font-serif text-3xl text-primary">
            {formatInr(moneyStats.released)}
          </p>
          <p className="mt-1 text-xs text-text-2">
            For approved steps &amp; confirmed fixes
          </p>
        </div>

        <div className="rounded-[16px] border border-border bg-surface p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-text-2">
            Money held safely
          </p>
          <p className="mt-2 font-serif text-3xl text-money">
            {formatInr(moneyStats.held)}
          </p>
          <p className="mt-1 text-xs text-text-2">
            Held safely until work is approved
          </p>
        </div>

        <div className="rounded-[16px] border border-border bg-surface p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-text-2">
            Steps waiting for approval
          </p>
          <p className="mt-2 font-serif text-3xl text-text">
            {moneyStats.waitingCount}
          </p>
          <button
            type="button"
            onClick={() => setActiveTab("approvals")}
            className="mt-1 text-xs font-semibold text-primary underline underline-offset-4 cursor-pointer"
          >
            Review pending proof
          </button>
        </div>
      </section>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Funder sections"
        className="no-print flex flex-wrap gap-2 border-b border-border pb-3"
      >
        {[
          { id: "overview" as const, label: "Funded problems" },
          {
            id: "approvals" as const,
            label: `Waiting for approval (${moneyStats.waitingCount})`,
          },
          { id: "fund" as const, label: "Fund a problem" },
          { id: "builders" as const, label: "Choose a builder" },
          { id: "receipts" as const, label: `Receipts (${payments.length})` },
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
                "rounded-full border px-4 py-2 text-sm font-semibold transition-colors cursor-pointer",
                active
                  ? "border-primary bg-primary text-on-primary"
                  : "border-border bg-surface text-text-2 hover:text-text",
              ].join(" ")}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* ===================================================================
          TAB 1: FUNDED PROBLEMS & HORIZONTAL STEP TRACKERS
         =================================================================== */}
      {activeTab === "overview" && (
        <section className="no-print space-y-5">
          {fundedProblems.map((problem) => {
            const linkedFix = fixedList.find((f) => f.problemId === problem.id);

            return (
              <article
                key={problem.id}
                className="rounded-[16px] border border-border bg-surface p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <TopicTag topic={problem.topic} />
                      <StatusPill status={problem.status} />
                      <span className="text-xs font-medium text-text-2">
                        {problem.city}, {problem.state}
                      </span>
                    </div>
                    <h2 className="mt-2.5 font-serif text-2xl font-normal text-text">
                      <Link
                        href={`/problems/${problem.id}`}
                        className="hover:text-primary"
                      >
                        {problem.title}
                      </Link>
                    </h2>
                    <p className="mt-1 text-sm text-text-2">
                      {problem.oneLineIdea}
                    </p>
                  </div>

                  <div className="flex flex-col items-end gap-2">
                    <span className="font-serif text-2xl text-money">
                      {formatInr(problem.fundingAmount)}
                    </span>
                    {linkedFix && (
                      <Link
                        href={`/funder/impact/${linkedFix.id}`}
                        className="rounded-full border border-primary bg-primary-tint px-3.5 py-1 text-xs font-semibold text-primary hover:bg-primary hover:text-on-primary"
                      >
                        Printable impact report
                      </Link>
                    )}
                  </div>
                </div>

                {/* Horizontal step tracker per problem */}
                <ol className="mt-5 grid gap-3 md:grid-cols-3">
                  {problem.steps.map((step, idx) => (
                    <li
                      key={step.id}
                      className="flex flex-col rounded-xl border border-border bg-bg p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wide text-text-2">
                          Step {idx + 1}
                        </span>
                        <span
                          className={[
                            "rounded-full px-2 py-0.5 text-[11px] font-bold",
                            step.status === "approved"
                              ? "bg-primary text-on-primary"
                              : step.status === "in_progress"
                                ? "bg-primary-tint text-primary"
                                : "bg-sunken text-text-2",
                          ].join(" ")}
                        >
                          {step.status === "approved"
                            ? "Approved"
                            : step.status === "in_progress"
                              ? "In progress"
                              : "Upcoming"}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm font-semibold text-text">
                        {step.title}
                      </p>
                      <div className="mt-auto flex items-center justify-between pt-3 text-xs">
                        <span className="font-semibold text-money">
                          {formatInr(step.amountInr)}
                        </span>
                        {step.isHoldback && (
                          <span className="text-text-2">30-day holdback</span>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              </article>
            );
          })}

          {/* Links to all 4 sample funder organisation pages */}
          <div className="rounded-[16px] border border-border bg-surface p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-text-2">
              Funder organisation pages
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {allFunders.map((f) => (
                <Link
                  key={f.id}
                  href={`/funders/${f.id}`}
                  className="inline-flex items-center gap-2 rounded-full border border-border bg-bg px-3.5 py-1.5 text-sm font-medium text-text hover:bg-sunken"
                >
                  <span>{f.name}</span>
                  <span className="text-xs text-text-2">({f.kind})</span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ===================================================================
          TAB 2: APPROVE STEP / ASK FOR CHANGES / OPEN A DISAGREEMENT
         =================================================================== */}
      {activeTab === "approvals" && (
        <section className="no-print space-y-5">
          {recentApprovalBanner && (
            <div
              role="status"
              className="rounded-xl border border-primary bg-primary-tint px-5 py-3.5 text-sm font-semibold text-primary"
            >
              {recentApprovalBanner}
            </div>
          )}

          {approvals.map((item) => {
            const fee = Math.round(item.stepAmountInr * 0.15);
            const builderShare = item.stepAmountInr - fee;

            return (
              <article
                key={item.id}
                className="rounded-[16px] border border-border bg-surface p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-text-2">
                      {item.city} &middot; {item.stepTitle}
                    </p>
                    <h2 className="mt-1 font-serif text-2xl font-normal text-text">
                      {item.problemTitle}
                    </h2>
                    <p className="mt-1 text-sm text-text-2">
                      Submitted by{" "}
                      <Link
                        href={`/profile/${item.builderId}`}
                        className="font-semibold text-primary underline underline-offset-4"
                      >
                        {item.builderName}
                      </Link>
                    </p>
                  </div>

                  <div className="flex flex-col items-end gap-1.5">
                    <span className="font-serif text-2xl text-money">
                      {formatInr(item.stepAmountInr)}
                    </span>
                    <span className="text-xs text-text-2">
                      Builder: {formatInr(builderShare)} &middot; 15% fee:{" "}
                      {formatInr(fee)}
                    </span>
                    {item.state === "waiting" && (
                      <span className="rounded-full bg-sunken px-3 py-0.5 text-xs font-semibold text-text">
                        Response deadline: {item.deadlineDays} days left
                      </span>
                    )}
                  </div>
                </div>

                {/* Builder proof block */}
                <div className="mt-5 grid gap-4 rounded-xl border border-border bg-bg p-4 md:grid-cols-2">
                  <div className="space-y-2 text-sm">
                    <p className="text-xs font-bold uppercase tracking-wider text-text-2">
                      Proof links
                    </p>
                    <p>
                      Working tool:{" "}
                      <a
                        href={item.liveLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-primary underline underline-offset-4"
                      >
                        {item.liveLink}
                      </a>
                    </p>
                    <p>
                      Screen recording:{" "}
                      <a
                        href={item.videoLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-primary underline underline-offset-4"
                      >
                        {item.videoLink}
                      </a>
                    </p>
                    <p className="pt-1 text-text-2">{item.notes}</p>
                  </div>

                  <div className="space-y-2 text-sm">
                    <p className="text-xs font-bold uppercase tracking-wider text-text-2">
                      Reported numbers
                    </p>
                    <p className="text-text">
                      <strong>Users:</strong> {item.metrics.users}
                    </p>
                    <p className="text-text">
                      <strong>Handled:</strong> {item.metrics.handled}
                    </p>
                    <p className="text-text">
                      <strong>Time saved:</strong> {item.metrics.timeSaved}
                    </p>
                  </div>
                </div>

                {/* Review actions */}
                {item.state === "waiting" ? (
                  <div className="mt-5 space-y-3">
                    <label className="block">
                      <span className="text-xs font-semibold text-text">
                        Comment for the builder (required if asking for changes)
                      </span>
                      <textarea
                        rows={2}
                        value={reviewComments[item.id] ?? ""}
                        onChange={(e) =>
                          setReviewComments((prev) => ({
                            ...prev,
                            [item.id]: e.target.value,
                          }))
                        }
                        placeholder="Add feedback or confirmation notes..."
                        className="mt-1.5 w-full rounded-xl border border-border bg-bg px-3.5 py-2 text-sm text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
                      />
                    </label>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleApproveStep(item)}
                        className="btn-chunky rounded-full border border-primary-hover bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
                      >
                        Approve step
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAskChanges(item)}
                        className="rounded-full border border-border-strong bg-bg px-5 py-2.5 text-sm font-semibold text-text hover:bg-sunken cursor-pointer"
                      >
                        Ask for changes
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDisagreementOpenId(
                            disagreementOpenId === item.id ? null : item.id,
                          )
                        }
                        className="ml-auto text-sm font-semibold text-money underline underline-offset-4 cursor-pointer"
                      >
                        Open a disagreement
                      </button>
                    </div>

                    {disagreementOpenId === item.id && (
                      <form
                        onSubmit={(e) => handleOpenDisagreement(e, item)}
                        className="space-y-2.5 rounded-xl border border-money bg-money-tint p-4"
                      >
                        <p className="text-sm font-semibold text-text">
                          Open a disagreement (sent to the admin queue)
                        </p>
                        <p className="text-xs text-text-2">
                          Funds stay held safely while an independent admin and
                          local checker review the proof.
                        </p>
                        <textarea
                          rows={2}
                          value={disagreementReason}
                          onChange={(e) =>
                            setDisagreementReason(e.target.value)
                          }
                          placeholder="Describe the disagreement plainly..."
                          required
                          className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-text focus:border-primary focus:outline-none"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="submit"
                            className="rounded-full bg-money px-4 py-1.5 text-xs font-semibold text-on-primary cursor-pointer"
                          >
                            Send to admin queue
                          </button>
                          <button
                            type="button"
                            onClick={() => setDisagreementOpenId(null)}
                            className="rounded-full border border-border bg-surface px-4 py-1.5 text-xs font-semibold text-text cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                ) : (
                  <div className="mt-4 rounded-xl border border-border bg-bg px-4 py-3 text-sm font-semibold text-text">
                    {item.state === "approved" &&
                      "Step done. Nice work. Payment released (demo)."}
                    {item.state === "changes_asked" &&
                      "Changes asked — waiting for builder to re-submit proof."}
                    {item.state === "disagreement" &&
                      "Disagreement logged in the admin queue. Funds remain held safely."}
                  </div>
                )}
              </article>
            );
          })}
        </section>
      )}

      {/* ===================================================================
          TAB 3: FUND FLOW (SERIOUS ZONE: calm, transparent 15% site fee)
         =================================================================== */}
      {activeTab === "fund" && (
        <section className="no-print mx-auto max-w-2xl rounded-[16px] border border-border bg-surface p-6 sm:p-8">
          <span className="inline-flex rounded-full bg-sunken px-3 py-0.5 text-xs font-semibold text-text-2">
            Demo only &middot; No real money charged
          </span>
          <h2 className="mt-3 font-serif text-3xl font-normal text-text">
            Fund a problem
          </h2>
          <p className="mt-1 text-sm text-text-2">
            Your money is held safely until the work is approved step by step.
          </p>

          {fundSuccessMsg && (
            <div
              role="status"
              className="mt-5 rounded-xl border border-primary bg-primary-tint p-4 text-sm font-medium text-primary"
            >
              {fundSuccessMsg}
            </div>
          )}

          <form onSubmit={handleFundSubmit} className="mt-6 space-y-5">
            <div>
              <label
                htmlFor="fund-problem-select"
                className="block text-sm font-semibold text-text"
              >
                Choose a problem
              </label>
              <select
                id="fund-problem-select"
                value={fundProblemId}
                onChange={(e) => {
                  setFundProblemId(e.target.value);
                  setConfirmedChecklist(false);
                }}
                className="mt-1.5 w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-sm font-medium text-text cursor-pointer"
              >
                {openProblems.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.city}: {p.title} ({formatInr(p.fundingAmount)})
                  </option>
                ))}
              </select>
            </div>

            {/* Full or partial amount */}
            <div>
              <span className="block text-sm font-semibold text-text">
                Funding amount
              </span>
              <div className="mt-2 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setFundMode("full")}
                  aria-pressed={fundMode === "full"}
                  className={[
                    "rounded-xl border p-3.5 text-left cursor-pointer",
                    fundMode === "full"
                      ? "border-primary bg-primary-tint"
                      : "border-border bg-bg",
                  ].join(" ")}
                >
                  <p className="text-sm font-semibold text-text">Full amount</p>
                  <p className="mt-0.5 font-serif text-xl text-money">
                    {formatInr(selectedFundProblem.fundingAmount)}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setFundMode("partial")}
                  aria-pressed={fundMode === "partial"}
                  className={[
                    "rounded-xl border p-3.5 text-left cursor-pointer",
                    fundMode === "partial"
                      ? "border-primary bg-primary-tint"
                      : "border-border bg-bg",
                  ].join(" ")}
                >
                  <p className="text-sm font-semibold text-text">
                    Partial amount
                  </p>
                  <p className="mt-0.5 text-xs text-text-2">
                    Chip in toward the goal
                  </p>
                </button>
              </div>

              {fundMode === "partial" && (
                <div className="mt-3">
                  <label
                    htmlFor="fund-partial-inr"
                    className="block text-xs font-semibold text-text"
                  >
                    Enter amount (INR)
                  </label>
                  <input
                    id="fund-partial-inr"
                    type="number"
                    min={1000}
                    step={1000}
                    value={partialAmount}
                    onChange={(e) => setPartialAmount(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-base font-semibold text-text focus:border-primary focus:outline-none"
                  />
                </div>
              )}
            </div>

            {/* Optional group funding */}
            <label className="flex items-start gap-3 rounded-xl border border-border bg-bg p-3.5 cursor-pointer">
              <input
                type="checkbox"
                checked={allowGroupFunding}
                onChange={(e) => setAllowGroupFunding(e.target.checked)}
                className="mt-1 h-4 w-4 accent-primary cursor-pointer"
              />
              <div>
                <p className="text-sm font-semibold text-text">
                  Allow group funding (others can join)
                </p>
                <p className="text-xs text-text-2">
                  Other local funders and trusts can pool together to reach the
                  full target.
                </p>
              </div>
            </label>

            {/* Confirm agreed "What counts as fixed" */}
            <div className="rounded-xl border border-border bg-bg p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-text-2">
                Agreed &ldquo;What counts as fixed&rdquo; checklist
              </p>
              <ul className="mt-2.5 space-y-1.5 text-sm text-text">
                {selectedFundProblem.whatCountsAsFixed.map((item, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="font-bold text-primary">{i + 1}.</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <label className="mt-3.5 flex items-start gap-2.5 border-t border-border pt-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmedChecklist}
                  onChange={(e) => setConfirmedChecklist(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-primary cursor-pointer"
                />
                <span className="text-xs font-semibold text-text">
                  I agree to release payments when these three items are met and
                  verified.
                </span>
              </label>
            </div>

            {/* Plain breakdown */}
            <div className="space-y-2 rounded-xl border border-border bg-bg p-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-text-2">Payment to builder (85%)</span>
                <span className="font-semibold text-text">
                  {formatInr(fundBuilderShare)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-text-2">Site fee (15%)</span>
                <span className="font-semibold text-text">
                  {formatInr(fundSiteFee)}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-border pt-2">
                <span className="font-semibold text-text">
                  Total held safely until approved
                </span>
                <span className="font-bold text-money">
                  {formatInr(contributionAmount)}
                </span>
              </div>
            </div>

            <p className="text-xs text-text-2">
              Messages happen on Solvenation. Contact details stay private
              unless both sides agree.
            </p>

            <MoneyGuardBanner
              problemTitle={selectedFundProblem.title}
              checkedAt={selectedFundProblem.checkedAt}
              humanConfirmedAt={selectedFundProblem.humanConfirmedAt}
              initialWatchState={selectedFundProblem.watchState}
            />

            <button
              type="submit"
              className="btn-chunky w-full rounded-full border border-primary-hover bg-primary px-6 py-3 text-base font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
            >
              Confirm demo funding
            </button>
          </form>
        </section>
      )}

      {/* ===================================================================
          TAB 4: SCORECARD, SHORTLIST & PICK + IN-SITE MESSAGES
         =================================================================== */}
      {activeTab === "builders" && (
        <div className="no-print">
          <SelectionWorkspace
            problem={matchableProblem}
            initialApplications={initialApplications}
            initialMessages={initialMessages}
            funderName={funder.name}
          />
        </div>
      )}

      {/* ===================================================================
          TAB 5: RECEIPTS + PRINTABLE RECEIPT VIEW
         =================================================================== */}
      {activeTab === "receipts" && (
        <section className="space-y-6">
          <div className="no-print overflow-x-auto rounded-[16px] border border-border bg-surface">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-sunken text-xs font-bold uppercase tracking-wider text-text-2">
                <tr>
                  <th className="px-5 py-3.5">Date</th>
                  <th className="px-5 py-3.5">Problem</th>
                  <th className="px-5 py-3.5">Total</th>
                  <th className="px-5 py-3.5">Site fee (15%)</th>
                  <th className="px-5 py-3.5">To builder</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {payments.map((pay) => {
                  const prob = problems.find((p) => p.id === pay.problemId);
                  return (
                    <tr key={pay.id}>
                      <td className="whitespace-nowrap px-5 py-3.5 text-text-2">
                        {pay.updatedAt}
                      </td>
                      <td className="px-5 py-3.5 font-medium text-text">
                        {prob?.title ?? pay.problemId}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 font-semibold text-money">
                        {formatInr(pay.grossAmountInr)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-text-2">
                        {formatInr(pay.siteFeeInr)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 font-semibold text-text">
                        {formatInr(pay.builderAmountInr)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5">
                        <span
                          className={[
                            "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                            pay.status === "released"
                              ? "bg-primary-tint text-primary"
                              : "bg-money-tint text-money",
                          ].join(" ")}
                        >
                          {pay.status === "released"
                            ? "Released"
                            : "Held safely"}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => setActiveReceipt(pay)}
                          className="font-semibold text-primary underline underline-offset-4 hover:text-primary-hover cursor-pointer"
                        >
                          Printable view
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Printable receipt sheet */}
          {activeReceipt && (
            <div className="print-sheet mx-auto max-w-xl rounded-[16px] border border-border bg-surface p-6 sm:p-8">
              <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
                <div>
                  <p className="font-serif text-2xl text-text">
                    Sol<span className="text-primary">venation</span>
                  </p>
                  <p className="text-xs text-text-2">
                    Payment Receipt (Sample / Demo) &middot; #{activeReceipt.id}
                  </p>
                </div>
                <div className="no-print flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="btn-chunky rounded-full border border-primary-hover bg-primary px-4 py-1.5 text-xs font-semibold text-on-primary cursor-pointer"
                  >
                    Print / Save PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveReceipt(null)}
                    className="rounded-full border border-border bg-bg px-3 py-1.5 text-xs font-semibold text-text-2 cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>

              <dl className="mt-5 space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <dt className="text-text-2">Date</dt>
                  <dd className="font-medium text-text">
                    {activeReceipt.updatedAt}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-text-2">Funder</dt>
                  <dd className="font-medium text-text">{funder.name}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-text-2">Problem</dt>
                  <dd className="max-w-xs text-right font-medium text-text">
                    {problems.find((p) => p.id === activeReceipt.problemId)
                      ?.title ?? activeReceipt.problemId}
                  </dd>
                </div>
                <div className="flex justify-between border-t border-border pt-3">
                  <dt className="text-text-2">Payment to builder (85%)</dt>
                  <dd className="font-semibold text-text">
                    {formatInr(activeReceipt.builderAmountInr)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-text-2">Site fee (15%)</dt>
                  <dd className="font-semibold text-text">
                    {formatInr(activeReceipt.siteFeeInr)}
                  </dd>
                </div>
                <div className="flex justify-between border-t border-border pt-3 text-base">
                  <dt className="font-semibold text-text">Total</dt>
                  <dd className="font-bold text-money">
                    {formatInr(activeReceipt.grossAmountInr)}
                  </dd>
                </div>
              </dl>

              <p className="mt-5 text-xs text-text-2">
                Status:{" "}
                {activeReceipt.status === "released"
                  ? "Released after step approval"
                  : "Held safely until work is approved"}
                . Sample data for demonstration only.
              </p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
