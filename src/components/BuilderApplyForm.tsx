"use client";

import { useEffect, useState } from "react";
import { formatInr } from "@/lib/format";
import type { BuilderLevel, Fixed, Problem } from "@/types";
import { useAppState } from "./AppStateProvider";
import { getBuilderLevel } from "./GrowingLeaf";

export const MY_APPLICATIONS_STORAGE_KEY = "solvenation_demo_my_applications";

export interface StoredBuilderApplication {
  problemId: string;
  problemTitle: string;
  shortPlan: string;
  timelineDays: number;
  proposedPriceInr: number;
  similarPastWork: string[];
  demoLink: string;
  availability: string;
  updatedAt: string;
}

const PLAN_MAX = 400;
const AVAILABILITY_MAX = 140;
const DEMO_LINK_MAX = 120;

function getApplicationCap(level: BuilderLevel): number {
  switch (level) {
    case "Grove":
      return 5;
    case "Tree":
      return 4;
    case "Sapling":
    case "Sprout":
      return 3;
  }
}

interface BuilderApplyFormProps {
  problem: Problem;
  completedFixes: Fixed[];
  windowDaysLeft: number;
  onClose?: () => void;
}

export function BuilderApplyForm({
  problem,
  completedFixes,
  windowDaysLeft,
  onClose,
}: BuilderApplyFormProps) {
  const { account, showToast } = useAppState();

  const fixedCount = account?.fixedCount ?? completedFixes.length;
  const level = getBuilderLevel(fixedCount);
  const maxOpenApps = getApplicationCap(level);

  const [allMyApps, setAllMyApps] = useState<StoredBuilderApplication[]>([]);
  const [editing, setEditing] = useState(true);

  // Form fields
  const [shortPlan, setShortPlan] = useState("");
  const [timelineDays, setTimelineDays] = useState(25);
  const [proposedPriceInr, setProposedPriceInr] = useState(
    problem.fundingAmount,
  );
  const [demoLink, setDemoLink] = useState("");
  const [availability, setAvailability] = useState("");
  const [error, setError] = useState("");

  // Hydrate stored open applications
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(MY_APPLICATIONS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as StoredBuilderApplication[];
        setAllMyApps(parsed);
        const existing = parsed.find((a) => a.problemId === problem.id);
        if (existing) {
          setShortPlan(existing.shortPlan);
          setTimelineDays(existing.timelineDays);
          setProposedPriceInr(existing.proposedPriceInr);
          setDemoLink(existing.demoLink);
          setAvailability(existing.availability);
          setEditing(false);
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, [problem.id]);

  const existingApp = allMyApps.find((a) => a.problemId === problem.id);
  const openCount = allMyApps.length;
  const atCap = !existingApp && openCount >= maxOpenApps;

  const autoPastWork = completedFixes.map((f) => `${f.title} (${f.city})`);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (atCap) {
      setError(
        `You already have ${openCount} of ${maxOpenApps} open applications. Withdraw one before applying to another.`,
      );
      return;
    }
    if (shortPlan.trim().length < 20) {
      setError("Write a short plan of at least 20 characters (what and how).");
      return;
    }
    if (!availability.trim()) {
      setError("Add your weekly availability.");
      return;
    }
    if (demoLink.trim()) {
      try {
        const u = new URL(demoLink.trim());
        if (!u.protocol.startsWith("http")) {
          setError("Demo link must start with https:// or http://.");
          return;
        }
      } catch {
        setError("Enter a valid demo link URL or leave it blank.");
        return;
      }
    }

    setError("");
    const entry: StoredBuilderApplication = {
      problemId: problem.id,
      problemTitle: problem.title,
      shortPlan: shortPlan.trim(),
      timelineDays: Math.max(5, Math.min(90, Number(timelineDays) || 25)),
      proposedPriceInr: Math.max(
        5000,
        Math.round(Number(proposedPriceInr) || problem.fundingAmount),
      ),
      similarPastWork: autoPastWork,
      demoLink: demoLink.trim(),
      availability: availability.trim(),
      updatedAt: new Date().toISOString().slice(0, 10),
    };

    const nextList = [
      entry,
      ...allMyApps.filter((a) => a.problemId !== problem.id),
    ];
    setAllMyApps(nextList);
    try {
      window.localStorage.setItem(
        MY_APPLICATIONS_STORAGE_KEY,
        JSON.stringify(nextList),
      );
    } catch {
      // Ignore storage errors
    }
    setEditing(false);
    showToast(
      existingApp
        ? "Application updated (demo). You can still edit until the window closes."
        : "Applied! You can edit your application until the window closes (demo).",
    );
  };

  const handleWithdraw = () => {
    const nextList = allMyApps.filter((a) => a.problemId !== problem.id);
    setAllMyApps(nextList);
    try {
      window.localStorage.setItem(
        MY_APPLICATIONS_STORAGE_KEY,
        JSON.stringify(nextList),
      );
    } catch {
      // Ignore storage errors
    }
    setEditing(true);
    showToast("Application withdrawn (demo).");
  };

  // =========================================================================
  // APPLIED SUMMARY STATE (editable until window closes)
  // =========================================================================
  if (existingApp && !editing) {
    return (
      <div className="rounded-[16px] border border-primary bg-primary-tint p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-primary px-3 py-0.5 text-xs font-bold text-on-primary">
              Applied
            </span>
            <span className="text-xs font-semibold text-primary">
              Editable for {windowDaysLeft} more{" "}
              {windowDaysLeft === 1 ? "day" : "days"}
            </span>
          </div>
          <span className="text-xs font-semibold text-text-2">
            Open applications: {openCount} / {maxOpenApps} ({level})
          </span>
        </div>

        <div className="rounded-xl border border-border bg-surface p-4 space-y-2 text-sm">
          <p className="font-semibold text-text">Your short plan</p>
          <p className="text-text-2">{existingApp.shortPlan}</p>
          <div className="flex flex-wrap gap-4 pt-2 text-xs text-text-2">
            <span>
              Timeline:{" "}
              <strong className="text-text">
                {existingApp.timelineDays} days
              </strong>
            </span>
            <span>
              Price:{" "}
              <strong className="text-money">
                {formatInr(existingApp.proposedPriceInr)}
              </strong>
            </span>
            <span>
              Availability:{" "}
              <strong className="text-text">{existingApp.availability}</strong>
            </span>
          </div>
        </div>

        <p className="text-xs text-text-2">
          Messages happen on Solvenation. Contact details stay private unless
          both sides agree.
        </p>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="btn-chunky rounded-full border border-primary-hover bg-primary px-5 py-2 text-sm font-semibold text-on-primary cursor-pointer"
          >
            Edit application
          </button>
          <button
            type="button"
            onClick={handleWithdraw}
            className="rounded-full border border-border-strong bg-surface px-4 py-2 text-sm font-semibold text-text-2 hover:text-text cursor-pointer"
          >
            Withdraw
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="rounded-[16px] border border-border bg-surface p-6 space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div>
          <h3 className="font-serif text-2xl font-normal text-text">
            {existingApp ? "Edit your application" : "Apply to take this up"}
          </h3>
          <p className="mt-1 text-xs text-text-2">
            Application window closes in{" "}
            <strong className="text-text">{windowDaysLeft} days</strong>. Step 1
            defaults to a small paid prototype so the funder can stop early.
          </p>
        </div>
        <span
          className={[
            "rounded-full border px-3 py-1 text-xs font-semibold",
            atCap
              ? "border-money bg-money-tint text-money"
              : "border-border bg-sunken text-text-2",
          ].join(" ")}
        >
          Open applications: {openCount} / {maxOpenApps} ({level} limit)
        </span>
      </div>

      {/* Short plan with live char counter */}
      <div>
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="apply-plan"
            className="text-sm font-semibold text-text"
          >
            Short plan (what and how)
          </label>
          <span className="text-xs text-text-2">
            {shortPlan.length} / {PLAN_MAX}
          </span>
        </div>
        <textarea
          id="apply-plan"
          rows={4}
          maxLength={PLAN_MAX}
          value={shortPlan}
          onChange={(e) => setShortPlan(e.target.value)}
          placeholder="Explain how you would build Step 1's small paid prototype and hit the 3 items in 'What counts as fixed'."
          className="mt-1.5 w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-sm text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
        />
      </div>

      {/* Timeline & Price */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="apply-timeline"
            className="block text-sm font-semibold text-text"
          >
            Timeline (days)
          </label>
          <input
            id="apply-timeline"
            type="number"
            min={5}
            max={90}
            value={timelineDays}
            onChange={(e) => setTimelineDays(Number(e.target.value))}
            className="mt-1.5 w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-sm font-semibold text-text focus:border-primary focus:outline-none"
          />
          <p className="mt-1 text-xs text-text-2">
            Estimated days to reach the 30-day live run.
          </p>
        </div>

        <div>
          <label
            htmlFor="apply-price"
            className="block text-sm font-semibold text-text"
          >
            Proposed price (INR)
          </label>
          <input
            id="apply-price"
            type="number"
            min={5000}
            step={1000}
            value={proposedPriceInr}
            onChange={(e) => setProposedPriceInr(Number(e.target.value))}
            className="mt-1.5 w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-sm font-semibold text-money focus:border-primary focus:outline-none"
          />
          <p className="mt-1 text-xs text-text-2">
            Target budget: {formatInr(problem.fundingAmount)} (includes 15% site
            fee).
          </p>
        </div>
      </div>

      {/* Auto-listed similar past work */}
      <div className="rounded-xl border border-border bg-bg p-4">
        <p className="text-xs font-bold uppercase tracking-wider text-text-2">
          Similar past work (auto-listed from your fixed problems)
        </p>
        {autoPastWork.length === 0 ? (
          <p className="mt-1.5 text-xs text-text-2">
            No confirmed fixes yet — you qualify for the reserved first-time
            builder shortlist slot.
          </p>
        ) : (
          <ul className="mt-2 space-y-1 text-sm text-text">
            {autoPastWork.map((item) => (
              <li key={item} className="flex items-center gap-2">
                <span className="text-primary">✓</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Optional demo link & Availability */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="apply-demo"
              className="text-sm font-semibold text-text"
            >
              Demo link (optional)
            </label>
            <span className="text-xs text-text-2">
              {demoLink.length} / {DEMO_LINK_MAX}
            </span>
          </div>
          <input
            id="apply-demo"
            type="url"
            maxLength={DEMO_LINK_MAX}
            value={demoLink}
            onChange={(e) => setDemoLink(e.target.value)}
            placeholder="https://example.com/prototype"
            className="mt-1.5 w-full rounded-xl border border-border bg-bg px-3.5 py-2 text-sm text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
          />
        </div>

        <div>
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="apply-avail"
              className="text-sm font-semibold text-text"
            >
              Availability
            </label>
            <span className="text-xs text-text-2">
              {availability.length} / {AVAILABILITY_MAX}
            </span>
          </div>
          <input
            id="apply-avail"
            type="text"
            maxLength={AVAILABILITY_MAX}
            value={availability}
            onChange={(e) => setAvailability(e.target.value)}
            placeholder="e.g. 20 hrs/week, can test on-site"
            className="mt-1.5 w-full rounded-xl border border-border bg-bg px-3.5 py-2 text-sm text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
          />
        </div>
      </div>

      <p className="text-xs text-text-2">
        Messages happen on Solvenation. Contact details stay private unless both
        sides agree.
      </p>

      {error && (
        <p role="alert" className="text-xs font-semibold text-money">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-border bg-bg px-4 py-2 text-sm font-semibold text-text-2 hover:text-text cursor-pointer"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={atCap}
          className="btn-chunky rounded-full border border-primary-hover bg-primary px-6 py-2.5 text-sm font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
        >
          {existingApp ? "Save changes" : "Submit application (demo)"}
        </button>
      </div>
    </form>
  );
}
