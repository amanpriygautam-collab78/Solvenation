"use client";

import Link from "next/link";
import { useState } from "react";
import { formatInr } from "@/lib/format";
import type {
  BuilderApplication,
  InSiteMessage,
  Problem,
} from "@/types";
import { useAppState } from "./AppStateProvider";
import { GrowingLeaf } from "./GrowingLeaf";
import { InSiteMessages } from "./InSiteMessages";

interface SelectionWorkspaceProps {
  problem: Problem;
  initialApplications: BuilderApplication[];
  initialMessages: InSiteMessage[];
  funderName: string;
}

export function ScoreBreakdownBars({
  scores,
}: {
  scores: BuilderApplication["scores"];
}) {
  const parts = [
    { label: 'Plan fit ("What counts as fixed")', val: scores.planFit, max: 30 },
    { label: "Local knowledge (area / checker vouch)", val: scores.localKnowledge, max: 20 },
    { label: "Track record (verified fixes & level)", val: scores.trackRecord, max: 20 },
    { label: "Timeline", val: scores.timeline, max: 15 },
    { label: "Price against budget", val: scores.priceFit, max: 15 },
  ];

  return (
    <div className="space-y-2">
      {parts.map((part) => {
        const pct = Math.round((part.val / part.max) * 100);
        return (
          <div key={part.label} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-text-2">{part.label}</span>
              <span className="font-semibold text-text">
                {part.val} / {part.max}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-sunken">
              <div
                style={{ width: `${pct}%` }}
                className="h-full rounded-full bg-primary"
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function SelectionWorkspace({
  problem,
  initialApplications,
  initialMessages,
  funderName,
}: SelectionWorkspaceProps) {
  const { showToast } = useAppState();
  const [apps, setApps] = useState<BuilderApplication[]>(initialApplications);
  const [autoPickVetoHours, setAutoPickVetoHours] = useState<number | null>(
    null,
  );
  const [waitlistInvitedId, setWaitlistInvitedId] = useState<string | null>(
    null,
  );

  const shortlist = apps.filter((a) => a.shortlisted).slice(0, 3);
  const pickedApp = apps.find(
    (a) => a.status === "picked" || a.status === "auto_picked",
  );
  const notPickedApps = apps.filter(
    (a) =>
      a.status === "not_picked" ||
      a.status === "waitlist" ||
      a.status === "teammate_requested",
  );

  const handleManualPick = (appId: string) => {
    setAutoPickVetoHours(null);
    setWaitlistInvitedId(null);
    setApps((prev) =>
      prev.map((a) =>
        a.id === appId
          ? { ...a, status: "picked" }
          : { ...a, status: "not_picked" },
      ),
    );
    const chosen = apps.find((a) => a.id === appId);
    showToast(
      `Picked ${chosen?.builderName ?? "builder"} — 30-day window started and full plan unlocked (demo).`,
    );
  };

  const handleSimulateAutoPick = () => {
    const topApp = [...apps].sort((a, b) => b.scores.total - a.scores.total)[0];
    if (!topApp) return;
    setAutoPickVetoHours(24);
    setWaitlistInvitedId(null);
    setApps((prev) =>
      prev.map((a) =>
        a.id === topApp.id
          ? { ...a, status: "auto_picked" }
          : { ...a, status: "not_picked" },
      ),
    );
    showToast(
      `3 days passed with no response — top score (${topApp.builderName}, ${topApp.scores.total}/100) auto-picked. 24-hour veto window open.`,
    );
  };

  const handleVetoAutoPick = () => {
    setAutoPickVetoHours(null);
    setApps((prev) => prev.map((a) => ({ ...a, status: "open" })));
    showToast(
      "Auto-pick vetoed within 24 hours. Shortlist reopened for your pick (demo).",
    );
  };

  const handleSimulateDropout = () => {
    if (!pickedApp) return;
    const waitlisted =
      apps.find((a) => a.status === "waitlist") ??
      apps.find(
        (a) =>
          a.id !== pickedApp.id &&
          a.status !== "dropped_out" &&
          a.shortlisted,
      );

    setAutoPickVetoHours(null);
    setApps((prev) =>
      prev.map((a) => {
        if (a.id === pickedApp.id) return { ...a, status: "dropped_out" };
        if (waitlisted && a.id === waitlisted.id) {
          return { ...a, status: "picked" };
        }
        return a;
      }),
    );

    if (waitlisted) {
      setWaitlistInvitedId(waitlisted.id);
      showToast(
        `${pickedApp.builderName} dropped out — waitlisted builder ${waitlisted.builderName} invited and unlocked (demo).`,
      );
    } else {
      showToast(`${pickedApp.builderName} dropped out — problem returned to shortlist.`);
    }
  };

  const handleNonPickedChoice = (
    appId: string,
    choice: "waitlist" | "teammate_requested",
  ) => {
    setApps((prev) =>
      prev.map((a) => (a.id === appId ? { ...a, status: choice } : a)),
    );
    showToast(
      choice === "waitlist"
        ? "Kept on waitlist — will be invited automatically if the picked builder drops out (demo)."
        : "Teammate request sent to the picked builder (demo).",
    );
  };

  const handleResetDemo = () => {
    setAutoPickVetoHours(null);
    setWaitlistInvitedId(null);
    setApps(initialApplications);
    showToast("Selection demo reset to open shortlist.");
  };

  return (
    <div className="space-y-8">
      {/* Header + Simulation controls (SERIOUS ZONE: calm, zero Buddy/confetti) */}
      <section className="rounded-[16px] border border-border bg-surface p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="rounded-full bg-sunken px-3 py-0.5 text-xs font-semibold text-text-2">
              7-day window closed &middot; Funder picks within 3 days
            </span>
            <h2 className="mt-2 font-serif text-2xl font-normal text-text">
              {problem.title}
            </h2>
            <p className="mt-1 text-sm text-text-2">
              {problem.city} &middot; Budget:{" "}
              <strong className="text-money">
                {formatInr(problem.fundingAmount)}
              </strong>{" "}
              &middot; Step 1 defaults to a small paid prototype so you can stop
              early.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {!pickedApp && (
              <button
                type="button"
                onClick={handleSimulateAutoPick}
                className="rounded-full border border-border-strong bg-bg px-4 py-2 text-xs font-semibold text-text hover:bg-sunken cursor-pointer"
              >
                Simulate 3-day no-response (auto-pick)
              </button>
            )}
            {pickedApp && (
              <button
                type="button"
                onClick={handleSimulateDropout}
                className="rounded-full border border-money bg-bg px-4 py-2 text-xs font-semibold text-money hover:bg-money-tint cursor-pointer"
              >
                Simulate picked builder drops out
              </button>
            )}
            <button
              type="button"
              onClick={handleResetDemo}
              className="rounded-full border border-border bg-bg px-3.5 py-2 text-xs font-semibold text-text-2 hover:text-text cursor-pointer"
            >
              Reset demo
            </button>
          </div>
        </div>

        {/* Auto-pick 24h veto banner */}
        {autoPickVetoHours !== null && pickedApp && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-money bg-money-tint p-4 text-sm"
          >
            <p className="text-text">
              <strong>Auto-picked after 3 days of no response:</strong>{" "}
              {pickedApp.builderName} ({pickedApp.scores.total}/100). You can
              veto this auto-pick within{" "}
              <strong>{autoPickVetoHours} hours</strong>.
            </p>
            <button
              type="button"
              onClick={handleVetoAutoPick}
              className="rounded-full bg-money px-4 py-1.5 text-xs font-semibold text-on-primary cursor-pointer"
            >
              Veto auto-pick (24h window)
            </button>
          </div>
        )}

        {/* Active picked builder banner */}
        {pickedApp && (
          <div className="rounded-xl border border-primary bg-primary-tint p-4 space-y-2 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-primary">
                Picked builder: {pickedApp.builderName} ({pickedApp.builderCity}
                , {pickedApp.builderLevel})
                {waitlistInvitedId === pickedApp.id &&
                  " — invited from waitlist"}
              </p>
              <span className="rounded-full bg-primary px-3 py-0.5 text-xs font-bold text-on-primary">
                30-day window active &middot; Full plan unlocked
              </span>
            </div>
            <p className="text-xs text-text">
              Step 1 starts with a small paid prototype (
              <strong>
                {formatInr(problem.steps[0]?.amountInr ?? 40000)}
              </strong>
              ) so you can check real accuracy before releasing later steps.
            </p>
          </div>
        )}
      </section>

      {/* ===================================================================
          TOP 3 SHORTLIST (with one-line "why" + reserved first-time slot)
         =================================================================== */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-serif text-2xl font-normal text-text">
            Top 3 shortlist
          </h3>
          <span className="text-xs font-medium text-text-2">
            One shortlist slot is reserved for a first-time builder when one
            applies
          </span>
        </div>

        <div className="grid gap-5 lg:grid-cols-3">
          {shortlist.map((app) => {
            const isPicked =
              app.status === "picked" || app.status === "auto_picked";
            const isDropped = app.status === "dropped_out";

            return (
              <article
                key={app.id}
                className={[
                  "flex flex-col rounded-[16px] border bg-surface p-5",
                  isPicked
                    ? "border-primary bg-primary-tint"
                    : isDropped
                      ? "border-border opacity-55"
                      : "border-border",
                ].join(" ")}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-sunken px-2.5 py-0.5 text-[11px] font-bold text-text">
                        Score: {app.scores.total} / 100
                      </span>
                      {app.isReservedFirstTimeSlot && (
                        <span className="rounded-full bg-sticker-lavender px-2.5 py-0.5 text-[11px] font-bold text-on-sticker">
                          Reserved first-time slot
                        </span>
                      )}
                    </div>
                    <h4 className="mt-2 font-serif text-xl font-normal text-text">
                      <Link
                        href={`/profile/${app.builderId}`}
                        className="hover:text-primary"
                      >
                        {app.builderName}
                      </Link>
                    </h4>
                    <p className="text-xs text-text-2">
                      {app.builderCity} &middot; {app.builderLevel}
                      {app.checkerVouchedBy
                        ? ` · Vouched by ${app.checkerVouchedBy}`
                        : ""}
                    </p>
                  </div>
                  <GrowingLeaf level={app.builderLevel} size={48} />
                </div>

                {app.shortlistReason && (
                  <p className="mt-3 rounded-xl border border-border bg-bg px-3 py-2 text-xs font-medium text-text">
                    <strong>Why shortlisted:</strong> {app.shortlistReason}
                  </p>
                )}

                <p className="mt-3 text-sm leading-relaxed text-text-2">
                  {app.shortPlan}
                </p>

                <div className="mt-3 flex flex-wrap gap-3 text-xs text-text-2">
                  <span>
                    Timeline:{" "}
                    <strong className="text-text">
                      {app.timelineDays} days
                    </strong>
                  </span>
                  <span>
                    Price:{" "}
                    <strong className="text-money">
                      {formatInr(app.proposedPriceInr)}
                    </strong>
                  </span>
                </div>

                {/* Full 5-part scorecard */}
                <div className="mt-4 border-t border-border pt-4">
                  <ScoreBreakdownBars scores={app.scores} />
                </div>

                <div className="mt-auto pt-5">
                  {isPicked ? (
                    <span className="inline-flex w-full items-center justify-center rounded-full bg-primary px-4 py-2 text-xs font-bold text-on-primary">
                      {app.status === "auto_picked"
                        ? "Auto-picked (24h veto window)"
                        : "Picked builder"}
                    </span>
                  ) : isDropped ? (
                    <span className="inline-flex w-full items-center justify-center rounded-full bg-sunken px-4 py-2 text-xs font-semibold text-text-2">
                      Dropped out
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleManualPick(app.id)}
                      className="btn-chunky w-full rounded-full border border-primary-hover bg-primary px-4 py-2 text-xs font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
                    >
                      Pick this builder
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* ===================================================================
          AFTER THE PICK: Non-picked applicants view (waitlist or teammate)
         =================================================================== */}
      {notPickedApps.length > 0 && (
        <section className="rounded-[16px] border border-border bg-surface p-6 space-y-4">
          <div>
            <h3 className="font-serif text-2xl font-normal text-text">
              Other applicants (&ldquo;Not picked this time&rdquo; view)
            </h3>
            <p className="mt-1 text-xs text-text-2">
              Preview what non-picked applicants see: a short feedback note and
              two choices.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {notPickedApps.map((app) => (
              <div
                key={app.id}
                className="rounded-xl border border-border bg-bg p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-text">
                    {app.builderName} ({app.builderCity})
                  </p>
                  <span className="rounded-full bg-sunken px-2.5 py-0.5 text-xs font-semibold text-text-2">
                    {app.status === "waitlist"
                      ? "On waitlist"
                      : app.status === "teammate_requested"
                        ? "Teammate requested"
                        : "Not picked this time"}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-text-2">
                  <strong>Feedback:</strong>{" "}
                  {app.feedbackNote ??
                    "Strong proposal — another applicant was a slightly closer match for this round."}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleNonPickedChoice(app.id, "waitlist")}
                    className={[
                      "rounded-full border px-3.5 py-1.5 text-xs font-semibold cursor-pointer",
                      app.status === "waitlist"
                        ? "border-primary bg-primary-tint text-primary"
                        : "border-border bg-surface text-text hover:bg-sunken",
                    ].join(" ")}
                  >
                    Keep me on the waitlist
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleNonPickedChoice(app.id, "teammate_requested")
                    }
                    className={[
                      "rounded-full border px-3.5 py-1.5 text-xs font-semibold cursor-pointer",
                      app.status === "teammate_requested"
                        ? "border-primary bg-primary-tint text-primary"
                        : "border-border bg-surface text-text hover:bg-sunken",
                    ].join(" ")}
                  >
                    Join as a teammate
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ===================================================================
          IN-SITE MESSAGES (with dual-consent Share contact details)
         =================================================================== */}
      <InSiteMessages
        problemId={problem.id}
        initialMessages={initialMessages}
        viewerRole="Funder"
        builderName={pickedApp?.builderName ?? shortlist[0]?.builderName ?? "Builder"}
        funderName={funderName}
      />
    </div>
  );
}
