"use client";

import Link from "next/link";
import { useState } from "react";
import { formatInr } from "@/lib/format";
import {
  isSeriousTopic,
  type InSiteMessage,
  type Problem,
  type Step,
  type Topic,
} from "@/types";
import { useAppState } from "./AppStateProvider";
import { ConfettiBurst } from "./ConfettiBurst";
import { InSiteMessages } from "./InSiteMessages";
import { MoneyGuardBanner } from "./MoneyGuardBanner";
import { StatusPill } from "./StatusPill";
import { TopicTag } from "./TopicTag";

type LiveStepStatus = Step["status"] | "changes_asked";

interface LiveStep extends Omit<Step, "status"> {
  status: LiveStepStatus;
  funderFeedback?: string;
}

interface ProgressPost {
  id: string;
  date: string;
  text: string;
}

function getSuggestedTools(topic: Topic): string[] {
  switch (topic) {
    case "City services":
      return [
        "Lightweight Next.js PWA (works on 3G)",
        "WhatsApp / SMS webhook",
        "Client-side image compression (<300 KB)",
        "Simple Postgres + CSV export",
      ];
    case "Health":
      return [
        "WhatsApp Business Cloud API",
        "Accessible mobile web map",
        "Timestamped freshness checks",
        "Privacy-first opt-in registry",
      ];
    case "Farming":
      return [
        "Daily mandi feed cron",
        "Marathi SMS & voice IVR gateway",
        "Missed-call opt-in handler",
      ];
    case "Education":
      return [
        "Static multilingual web form (EN/HI/MR)",
        "Printable A4 checklist view",
        "Scheduled SMS deadline reminders",
      ];
    case "Small business":
      return [
        "Offline-first IndexedDB web app",
        "Hindi & Marathi plain-word UI",
        "One-tap Excel / PDF summary export",
      ];
    case "Safety and transparency":
      return [
        "Metadata-stripped anonymous form",
        "PDF table parser with page citations",
        "Printable A4 ward notice export",
      ];
  }
}

export function BuilderProblemWorkspaceClient({
  problem,
  initialMessages,
}: {
  problem: Problem;
  initialMessages: InSiteMessage[];
}) {
  const { showToast } = useAppState();
  const serious = isSeriousTopic(problem.topic);

  // Live step state
  const [steps, setSteps] = useState<LiveStep[]>(() =>
    problem.steps.map((s) => ({ ...s })),
  );
  const [daysLeft, setDaysLeft] = useState(18);
  const [claimed, setClaimed] = useState(true);
  const [celebrating, setCelebrating] = useState(false);
  const [lastApprovedMsg, setLastApprovedMsg] = useState<string | null>(null);

  // Proof submission form
  const [liveLink, setLiveLink] = useState("");
  const [videoLink, setVideoLink] = useState("");
  const [metricUsers, setMetricUsers] = useState("");
  const [metricHandled, setMetricHandled] = useState("");
  const [metricTimeSaved, setMetricTimeSaved] = useState("");
  const [proofNotes, setProofNotes] = useState("");
  const [proofError, setProofError] = useState("");

  // Progress updates feed
  const [updates, setUpdates] = useState<ProgressPost[]>([
    {
      id: "upd-1",
      date: "4 days ago",
      text: "Finished mobile upload compression and tested on an older Android phone over 3G.",
    },
  ]);
  const [newUpdate, setNewUpdate] = useState("");

  // Workspace secondary actions
  const [moreTimeOpen, setMoreTimeOpen] = useState(false);
  const [moreTimeReason, setMoreTimeReason] = useState("");
  const [giveBackOpen, setGiveBackOpen] = useState(false);
  const [teammates, setTeammates] = useState<string[]>([]);
  const [teammateInput, setTeammateInput] = useState("");

  // Find current active step (first non-approved step)
  const activeStepIndex = steps.findIndex((s) => s.status !== "approved");
  const activeStep = activeStepIndex >= 0 ? steps[activeStepIndex] : null;
  const allApproved = activeStep === null;

  const suggestedTools = getSuggestedTools(problem.topic);

  const handleSubmitProof = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStep) return;
    if (!liveLink.trim() || !videoLink.trim() || !proofNotes.trim()) {
      setProofError(
        "Please add a working link, a screen-recording link, and short notes.",
      );
      return;
    }
    setProofError("");
    setLastApprovedMsg(null);
    setSteps((prev) =>
      prev.map((step, idx) =>
        idx === activeStepIndex
          ? { ...step, status: "submitted", funderFeedback: undefined }
          : step,
      ),
    );
    showToast(
      "Proof submitted! Waiting for the funder's approval (7-day response timer).",
    );
  };

  const handleSimulateApprove = () => {
    if (!activeStep) return;
    setSteps((prev) =>
      prev.map((step, idx) => {
        if (idx === activeStepIndex) {
          return { ...step, status: "approved", funderFeedback: undefined };
        }
        if (idx === activeStepIndex + 1 && step.status === "upcoming") {
          return { ...step, status: "in_progress" };
        }
        return step;
      }),
    );
    setLiveLink("");
    setVideoLink("");
    setMetricUsers("");
    setMetricHandled("");
    setMetricTimeSaved("");
    setProofNotes("");
    setLastApprovedMsg("Step done. Nice work.");
    if (!serious) {
      setCelebrating(true);
      window.setTimeout(() => setCelebrating(false), 950);
    }
    showToast("Step done. Nice work. Payment step released (demo).");
  };

  const handleSimulateChanges = () => {
    if (!activeStep) return;
    setLastApprovedMsg(null);
    setSteps((prev) =>
      prev.map((step, idx) =>
        idx === activeStepIndex
          ? {
              ...step,
              status: "changes_asked",
              funderFeedback:
                "Looks close! Please confirm the form works smoothly on a slow 3G connection and add a short Marathi label before re-submitting.",
            }
          : step,
      ),
    );
    showToast("Simulated funder response: Changes asked.");
  };

  const handlePostUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUpdate.trim()) return;
    setUpdates((prev) => [
      { id: `upd-${Date.now()}`, date: "Just now", text: newUpdate.trim() },
      ...prev,
    ]);
    setNewUpdate("");
    setDaysLeft(30);
    showToast("Progress update posted — 30-day claim timer reset!");
  };

  const handleAskMoreTime = (e: React.FormEvent) => {
    e.preventDefault();
    if (!moreTimeReason.trim()) return;
    setDaysLeft((prev) => prev + 14);
    setMoreTimeReason("");
    setMoreTimeOpen(false);
    showToast("Demo only — requested 14 extra days from funder.");
  };

  const handleInviteTeammate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!teammateInput.trim()) return;
    setTeammates((prev) => [...prev, teammateInput.trim()]);
    setTeammateInput("");
    showToast("Demo only — teammate invite sent.");
  };

  const handleGiveBack = () => {
    setClaimed(false);
    setGiveBackOpen(false);
    showToast("Problem returned to the board.");
  };

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center justify-between">
        <Link
          href="/builder"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:text-primary-hover"
        >
          <span aria-hidden="true">&larr;</span>
          <span>Back to Builder dashboard</span>
        </Link>
        <Link
          href={`/problems/${problem.id}`}
          className="text-sm font-medium text-text-2 underline decoration-border-strong underline-offset-4 hover:text-text"
        >
          View public problem page
        </Link>
      </nav>

      {/* Header */}
      <header className="rounded-[16px] border border-border bg-surface p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <TopicTag topic={problem.topic} />
            <StatusPill status={allApproved ? "Fixed" : problem.status} />
            <span className="text-sm font-medium text-text-2">
              {problem.city}, {problem.state}
            </span>
          </div>
          {claimed && !allApproved && (
            <span className="rounded-full bg-sticker-marigold px-3.5 py-1 text-xs font-bold text-on-sticker">
              {daysLeft} days left on claim
            </span>
          )}
        </div>

        <h1 className="mt-4 font-serif text-3xl font-normal tracking-tight text-text sm:text-4xl">
          {problem.title}
        </h1>
        <p className="mt-2 text-base text-text-2">{problem.oneLineIdea}</p>

        {!claimed && (
          <div className="mt-5 rounded-xl border border-money bg-money-tint p-4 text-sm text-text">
            You gave this problem back to the board.{" "}
            <Link
              href="/builder"
              className="font-semibold text-primary underline underline-offset-4"
            >
              Return to your dashboard
            </Link>
            .
          </div>
        )}
      </header>

      {/* ===================================================================
          HORIZONTAL STEP TRACKER (amounts + held-back final part)
         =================================================================== */}
      <section className="relative rounded-[16px] border border-border bg-surface p-6">
        <ConfettiBurst active={celebrating && !serious} />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-2xl font-normal text-text">
              Steps &amp; payment schedule
            </h2>
            <p className="mt-0.5 text-sm text-text-2">
              Paid step by step as work is approved. Site fee (15%) is included
              in each breakdown.
            </p>
          </div>
          <span className="text-sm font-semibold text-money">
            Total funding: {formatInr(problem.fundingAmount)}
          </span>
        </div>

        <div className="mt-4">
          <MoneyGuardBanner
            problemTitle={problem.title}
            checkedAt={problem.checkedAt}
            humanConfirmedAt={problem.humanConfirmedAt}
            initialWatchState={problem.watchState}
          />
        </div>

        {lastApprovedMsg && (
          <div
            role="status"
            className="mt-4 rounded-xl border border-primary bg-primary-tint px-4 py-3 text-sm font-semibold text-primary"
          >
            {lastApprovedMsg}{" "}
            {allApproved
              ? "Fixed. Someone's day just got easier."
              : "The next step is now ready."}
          </div>
        )}

        <ol className="mt-5 grid gap-4 md:grid-cols-3">
          {steps.map((step, idx) => {
            const isCurrent = idx === activeStepIndex;
            const statusLabel =
              step.status === "approved"
                ? "Approved"
                : step.status === "submitted"
                  ? "Waiting for approval"
                  : step.status === "changes_asked"
                    ? "Changes asked"
                    : step.status === "in_progress"
                      ? "In progress"
                      : "Upcoming";

            const badgeClass =
              step.status === "approved"
                ? "bg-primary text-on-primary"
                : step.status === "submitted"
                  ? "bg-sticker-marigold text-on-sticker"
                  : step.status === "changes_asked"
                    ? "bg-money-tint text-money"
                    : isCurrent
                      ? "bg-primary-tint text-primary"
                      : "bg-sunken text-text-2";

            return (
              <li
                key={step.id}
                className={[
                  "flex flex-col rounded-xl border p-4",
                  isCurrent
                    ? "border-primary bg-bg"
                    : "border-border bg-bg",
                ].join(" ")}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-text-2">
                    Step {idx + 1}
                  </span>
                  <span
                    className={[
                      "rounded-full px-2.5 py-0.5 text-[11px] font-bold",
                      badgeClass,
                    ].join(" ")}
                  >
                    {statusLabel}
                  </span>
                </div>

                <h3 className="mt-2 font-serif text-lg font-normal text-text">
                  {step.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-text-2">
                  {step.description}
                </p>

                <div className="mt-auto flex items-center justify-between gap-2 border-t border-border pt-3 mt-4">
                  <span className="text-sm font-bold text-money">
                    {formatInr(step.amountInr)}
                  </span>
                  {step.isPrototype && (
                    <span className="rounded-full bg-primary-tint px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                      Small paid prototype
                    </span>
                  )}
                  {step.isHoldback && (
                    <span className="rounded-full border border-border-strong bg-surface px-2.5 py-0.5 text-[11px] font-semibold text-text-2">
                      Held back · 30-day run
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Main two-column workspace */}
      <div className="grid gap-8 lg:grid-cols-[1.35fr_0.85fr] lg:items-start">
        {/* LEFT COLUMN: Submit proof + Full plan + Checklist */}
        <div className="space-y-8">
          {/* SUBMIT PROOF FOR ACTIVE STEP */}
          {claimed && activeStep && (
            <section className="rounded-[16px] border border-border bg-surface p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-serif text-2xl font-normal text-text">
                  Submit proof: Step {activeStepIndex + 1} — {activeStep.title}
                </h2>
                <span className="text-sm font-semibold text-money">
                  {formatInr(activeStep.amountInr)}
                </span>
              </div>

              {/* WAITING FOR APPROVAL STATE + 7-DAY TIMER + DEMO SIMULATOR */}
              {activeStep.status === "submitted" ? (
                <div className="mt-5 space-y-4">
                  <div className="rounded-xl border border-primary bg-primary-tint p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-base font-semibold text-primary">
                        Waiting for the funder&rsquo;s approval
                      </p>
                      <span className="rounded-full bg-surface px-3 py-1 text-xs font-bold text-text">
                        7 days left for funder to respond
                      </span>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-text">
                      Your proof links and numbers have been sent to{" "}
                      <strong>{problem.whoPays}</strong>. Funds stay held safely
                      until the step is approved.
                    </p>
                  </div>

                  {/* Demo funder response simulator */}
                  <div className="rounded-xl border border-dashed border-border-strong bg-bg p-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-text-2">
                      Demo: Simulate funder response
                    </p>
                    <p className="mt-1 text-xs text-text-2">
                      Try both outcomes below to preview the approval
                      celebration or a change request.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        onClick={handleSimulateApprove}
                        className="btn-chunky rounded-full border border-primary-hover bg-primary px-5 py-2 text-sm font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
                      >
                        Approve step
                      </button>
                      <button
                        type="button"
                        onClick={handleSimulateChanges}
                        className="rounded-full border border-money bg-surface px-5 py-2 text-sm font-semibold text-money hover:bg-money-tint cursor-pointer"
                      >
                        Ask for changes
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={handleSubmitProof}
                  noValidate
                  className="mt-5 space-y-4"
                >
                  {activeStep.status === "changes_asked" &&
                    activeStep.funderFeedback && (
                      <div className="rounded-xl border border-money bg-money-tint p-4">
                        <p className="text-xs font-bold uppercase tracking-wider text-money">
                          Changes asked by funder
                        </p>
                        <p className="mt-1 text-sm leading-relaxed text-text">
                          {activeStep.funderFeedback}
                        </p>
                      </div>
                    )}

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="proof-live-link"
                        className="block text-sm font-semibold text-text"
                      >
                        Working link
                      </label>
                      <input
                        id="proof-live-link"
                        type="url"
                        value={liveLink}
                        onChange={(e) => setLiveLink(e.target.value)}
                        placeholder="https://example.com/demo-app"
                        className="mt-1.5 w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-sm text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="proof-video-link"
                        className="block text-sm font-semibold text-text"
                      >
                        Screen-recording link
                      </label>
                      <input
                        id="proof-video-link"
                        type="url"
                        value={videoLink}
                        onChange={(e) => setVideoLink(e.target.value)}
                        placeholder="https://example.com/walkthrough"
                        className="mt-1.5 w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-sm text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Short numbers */}
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label
                        htmlFor="proof-users"
                        className="block text-xs font-semibold text-text"
                      >
                        Users tested
                      </label>
                      <input
                        id="proof-users"
                        type="text"
                        value={metricUsers}
                        onChange={(e) => setMetricUsers(e.target.value)}
                        placeholder="e.g. 45 residents"
                        className="mt-1 w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="proof-handled"
                        className="block text-xs font-semibold text-text"
                      >
                        Reports handled
                      </label>
                      <input
                        id="proof-handled"
                        type="text"
                        value={metricHandled}
                        onChange={(e) => setMetricHandled(e.target.value)}
                        placeholder="e.g. 120 photos"
                        className="mt-1 w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="proof-time"
                        className="block text-xs font-semibold text-text"
                      >
                        Time saved
                      </label>
                      <input
                        id="proof-time"
                        type="text"
                        value={metricTimeSaved}
                        onChange={(e) => setMetricTimeSaved(e.target.value)}
                        placeholder="e.g. 3 hrs / week"
                        className="mt-1 w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="proof-notes"
                      className="block text-sm font-semibold text-text"
                    >
                      Notes for the funder and local checker
                    </label>
                    <textarea
                      id="proof-notes"
                      rows={3}
                      value={proofNotes}
                      onChange={(e) => setProofNotes(e.target.value)}
                      placeholder="What works now, what you tested on the ground, and how to try it."
                      className="mt-1.5 w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-sm text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
                    />
                  </div>

                  {proofError && (
                    <p role="alert" className="text-xs font-semibold text-money">
                      {proofError}
                    </p>
                  )}

                  <button
                    type="submit"
                    className="btn-chunky rounded-full border border-primary-hover bg-primary px-6 py-2.5 text-sm font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
                  >
                    Submit proof for approval
                  </button>
                </form>
              )}
            </section>
          )}

          {/* FULL UNLOCKED PLAN */}
          <section className="rounded-[16px] border border-border bg-surface p-6 space-y-5">
            <h2 className="font-serif text-2xl font-normal text-text">
              Full plan
            </h2>

            <div className="rounded-xl border border-border bg-bg p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-primary">
                What to build
              </p>
              <p className="mt-1.5 text-base leading-relaxed text-text">
                {problem.brief.fullPlan}
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-border bg-bg p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-text-2">
                  Suggested tools
                </p>
                <ul className="mt-2 space-y-1.5 text-sm text-text">
                  {suggestedTools.map((tool) => (
                    <li key={tool} className="flex items-start gap-2">
                      <span className="text-primary">&bull;</span>
                      <span>{tool}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-border bg-bg p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-text-2">
                  First-version scope
                </p>
                <ul className="mt-2 space-y-1.5 text-sm text-text">
                  {problem.steps.map((s) => (
                    <li key={s.id} className="flex items-start gap-2">
                      <span className="text-primary">&bull;</span>
                      <span>{s.title}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-bg p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-text-2">
                Local notes
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-text">
                {problem.brief.localNotes}
              </p>
            </div>

            <div className="rounded-xl border border-border bg-bg p-4 text-sm text-text-2">
              Messages happen on Solvenation. Contact details stay private
              unless both sides agree.
            </div>
          </section>

          {/* IN-SITE MESSAGES */}
          <InSiteMessages
            problemId={problem.id}
            initialMessages={initialMessages}
            viewerRole="Builder"
            builderName="Meera Kulkarni"
            funderName={problem.whoPays}
          />

          {/* WHAT COUNTS AS FIXED CHECKLIST */}
          <section className="rounded-[16px] border border-border bg-surface p-6">
            <h2 className="font-serif text-2xl font-normal text-text">
              What counts as fixed
            </h2>
            <ul className="mt-4 space-y-2.5">
              {problem.whatCountsAsFixed.map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-3 rounded-xl border border-border bg-bg p-3.5"
                >
                  <span
                    aria-hidden="true"
                    className={[
                      "mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-xs font-bold",
                      allApproved
                        ? "border-primary bg-primary text-on-primary"
                        : "border-border-strong bg-surface text-text-2",
                    ].join(" ")}
                  >
                    {allApproved ? "✓" : idx + 1}
                  </span>
                  <span className="text-sm leading-relaxed text-text">
                    {item}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* RIGHT COLUMN: Progress updates + Claim controls + Invite teammate */}
        <aside className="space-y-6">
          {/* Progress updates (keeps claim alive & resets 30-day timer) */}
          <section className="rounded-[16px] border border-border bg-surface p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif text-xl font-normal text-text">
                Progress updates
              </h2>
              <span className="rounded-full bg-primary-tint px-2.5 py-0.5 text-xs font-bold text-primary">
                Resets 30-day timer
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-text-2">
              Short weekly notes keep your claim alive and show funders steady
              momentum.
            </p>

            {claimed && (
              <form onSubmit={handlePostUpdate} className="mt-4 space-y-2.5">
                <label className="block">
                  <span className="sr-only">Write a progress update</span>
                  <textarea
                    rows={2}
                    value={newUpdate}
                    onChange={(e) => setNewUpdate(e.target.value)}
                    placeholder="What did you build or test this week?"
                    className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
                  />
                </label>
                <button
                  type="submit"
                  className="btn-chunky w-full rounded-full border border-primary-hover bg-primary px-4 py-2 text-sm font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
                >
                  Post update &amp; reset timer
                </button>
              </form>
            )}

            <ul className="mt-4 space-y-2.5 border-t border-border pt-4">
              {updates.map((upd) => (
                <li
                  key={upd.id}
                  className="rounded-xl border border-border bg-bg p-3"
                >
                  <p className="text-[11px] font-semibold text-text-2">
                    {upd.date}
                  </p>
                  <p className="mt-1 text-sm text-text">{upd.text}</p>
                </li>
              ))}
            </ul>
          </section>

          {/* Invite a teammate (fake) */}
          <section className="rounded-[16px] border border-border bg-surface p-6">
            <h2 className="font-serif text-xl font-normal text-text">
              Invite a teammate
            </h2>
            <p className="mt-1 text-xs text-text-2">
              Demo only — add a designer or backend helper to this problem.
            </p>
            <form
              onSubmit={handleInviteTeammate}
              className="mt-3 flex items-center gap-2"
            >
              <label className="flex-1">
                <span className="sr-only">Teammate name or email</span>
                <input
                  type="text"
                  value={teammateInput}
                  onChange={(e) => setTeammateInput(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full rounded-full border border-border bg-bg px-3.5 py-2 text-sm text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
                />
              </label>
              <button
                type="submit"
                className="rounded-full border border-border-strong bg-bg px-4 py-2 text-xs font-semibold text-text hover:bg-sunken cursor-pointer"
              >
                Invite
              </button>
            </form>
            {teammates.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {teammates.map((tm, i) => (
                  <span
                    key={i}
                    className="rounded-full bg-primary-tint px-3 py-1 text-xs font-semibold text-primary"
                  >
                    {tm} (invited)
                  </span>
                ))}
              </div>
            )}
          </section>

          {/* Ask for more time & Give this problem back */}
          {claimed && !allApproved && (
            <section className="rounded-[16px] border border-border bg-surface p-6 space-y-3">
              <h2 className="font-serif text-xl font-normal text-text">
                Need a hand with timing?
              </h2>

              <button
                type="button"
                onClick={() => setMoreTimeOpen((prev) => !prev)}
                className="w-full rounded-full border border-border bg-bg px-4 py-2 text-sm font-semibold text-text hover:bg-sunken cursor-pointer"
              >
                Ask for more time
              </button>

              {moreTimeOpen && (
                <form
                  onSubmit={handleAskMoreTime}
                  className="space-y-2 rounded-xl border border-border bg-bg p-3.5"
                >
                  <label className="block text-xs font-semibold text-text">
                    Why do you need 14 more days?
                  </label>
                  <textarea
                    rows={2}
                    value={moreTimeReason}
                    onChange={(e) => setMoreTimeReason(e.target.value)}
                    placeholder="e.g. Waiting on ward supervisor sign-off for test phone numbers."
                    required
                    className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-xs text-text focus:border-primary focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-on-primary cursor-pointer"
                  >
                    Send request (+14 days demo)
                  </button>
                </form>
              )}

              <button
                type="button"
                onClick={() => setGiveBackOpen((prev) => !prev)}
                className="w-full rounded-full border border-money bg-bg px-4 py-2 text-sm font-semibold text-money hover:bg-money-tint cursor-pointer"
              >
                Give this problem back
              </button>

              {giveBackOpen && (
                <div className="space-y-2 rounded-xl border border-money bg-money-tint p-3.5">
                  <p className="text-xs text-text">
                    Returning this problem unlocks it for another local builder
                    right away.
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleGiveBack}
                      className="rounded-full bg-money px-3.5 py-1.5 text-xs font-semibold text-on-primary cursor-pointer"
                    >
                      Yes, give it back
                    </button>
                    <button
                      type="button"
                      onClick={() => setGiveBackOpen(false)}
                      className="rounded-full border border-border bg-surface px-3.5 py-1.5 text-xs font-semibold text-text cursor-pointer"
                    >
                      Keep working
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
