"use client";

import Link from "next/link";
import { useState } from "react";
import type { WatchState } from "@/types";
import { useAppState } from "./AppStateProvider";

interface MoneyGuardBannerProps {
  problemTitle: string;
  checkedAt?: string;
  humanConfirmedAt?: string;
  initialWatchState?: WatchState;
  onPauseChange?: (paused: boolean) => void;
}

function daysAgo(isoDate?: string, fallbackDays = 3): number {
  if (!isoDate) return fallbackDays;
  const ms = Date.now() - new Date(isoDate).getTime();
  if (Number.isNaN(ms)) return fallbackDays;
  return Math.max(0, Math.floor(ms / (1000 * 60 * 60 * 24)));
}

/**
 * Calm SERIOUS ZONE Money Guard:
 * Requires a fresh automatic check (< 7 days) AND a local checker confirmation (< 14 days)
 * before funding, opening applications, or releasing a step payment.
 * Pauses actions if the problem becomes possibly_fixed or fixed_by_others.
 */
export function MoneyGuardBanner({
  problemTitle,
  checkedAt,
  humanConfirmedAt,
  initialWatchState = "open",
  onPauseChange,
}: MoneyGuardBannerProps) {
  const { showToast } = useAppState();
  const [simulatedState, setSimulatedState] =
    useState<WatchState>(initialWatchState);
  const [funderDecision, setFunderDecision] = useState<
    "stopped" | "redirected" | null
  >(null);

  const autoDays = daysAgo(checkedAt, 2);
  const humanDays = daysAgo(humanConfirmedAt, 6);
  const autoFresh = autoDays < 7;
  const humanFresh = humanDays < 14;

  const isPaused =
    simulatedState === "possibly_fixed" ||
    simulatedState === "fixed_by_others" ||
    !autoFresh ||
    !humanFresh;

  const toggleSimulate = () => {
    const next: WatchState =
      simulatedState === "open" ? "possibly_fixed" : "open";
    setSimulatedState(next);
    setFunderDecision(null);
    onPauseChange?.(next !== "open");
    showToast(
      next === "possibly_fixed"
        ? "Demo: Money Guard paused funding & applications (possibly_fixed)."
        : "Demo: Money Guard cleared — checks fresh.",
    );
  };

  return (
    <div
      className={[
        "rounded-xl border p-4 text-xs space-y-2.5",
        isPaused
          ? "border-money bg-money-tint text-text"
          : "border-border bg-bg text-text-2",
      ].join(" ")}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-bold uppercase tracking-wider text-text">
          Money Guard {isPaused ? "— Paused" : "— Checks fresh"}
        </p>
        <button
          type="button"
          onClick={toggleSimulate}
          className="text-[11px] font-semibold text-primary underline underline-offset-4 cursor-pointer"
        >
          {simulatedState === "open"
            ? "Simulate possibly_fixed pause"
            : "Reset to fresh checks"}
        </button>
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1">
        <span>
          {autoFresh ? "✓" : "!"} Auto check: {autoDays}d ago (must be &lt;7d)
        </span>
        <span>
          {humanFresh ? "✓" : "!"} Local checker: {humanDays}d ago (must be
          &lt;14d)
        </span>
      </div>

      {isPaused && (
        <div className="space-y-2 border-t border-money/30 pt-2.5">
          <p className="text-xs leading-relaxed text-text">
            <strong>Funding and applications paused:</strong> Recent evidence
            suggests &ldquo;{problemTitle}&rdquo; may already be fixed by
            someone else (
            <a
              href="https://example.com/recent-department-launch"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-primary underline"
            >
              view evidence link
            </a>
            ). Your money stays held safely while a local checker confirms.
          </p>

          {funderDecision ? (
            <p className="font-semibold text-primary">
              {funderDecision === "stopped"
                ? "Recorded (demo): Funding paused — no further steps will release."
                : "Recorded (demo): Ready to redirect held funds to another open problem."}
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setFunderDecision("stopped");
                  showToast("Demo: Funding stopped and held safely.");
                }}
                className="rounded-full border border-money bg-surface px-3 py-1 text-xs font-semibold text-money cursor-pointer"
              >
                Stop &amp; hold safely
              </button>
              <Link
                href="/problems?status=Spotted"
                onClick={() => {
                  setFunderDecision("redirected");
                  showToast("Demo: Choose another open problem to redirect funds.");
                }}
                className="rounded-full border border-primary bg-primary px-3 py-1 text-xs font-semibold text-on-primary"
              >
                Redirect to another problem
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
