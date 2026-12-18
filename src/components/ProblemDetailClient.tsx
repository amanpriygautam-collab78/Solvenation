"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getTopicStickerClass } from "@/lib/format";
import { formatDate } from "@/lib/formatDate";
import { isSeriousTopic, type Problem, type ProblemStatus, type SourceType } from "@/types";
import { useAppState } from "./AppStateProvider";
import { FadeUp } from "./FadeUp";
import { StatusPill } from "./StatusPill";
import { TopicTag } from "./TopicTag";
import { WhatCouldBeBuiltCard } from "./WhatCouldBeBuiltCard";

const HONEST_TIMELINE_STAGES: ProblemStatus[] = [
  "Spotted",
  "Many are facing this",
  "Fixed by others",
];

const SOURCE_BADGE_STYLES: Record<SourceType, string> = {
  news: "bg-sticker-sky text-on-sticker",
  tender: "bg-sticker-lavender text-on-sticker",
  complaint: "bg-sticker-peach text-on-sticker",
  "job post": "bg-sticker-marigold text-on-sticker",
  record: "bg-sticker-lime text-on-sticker",
  challenge: "bg-sticker-marigold text-on-sticker",
};

interface ProblemDetailClientProps {
  problem: Problem;
  similarProblems: Problem[];
}

export function ProblemDetailClient({
  problem,
  similarProblems,
}: ProblemDetailClientProps) {
  const { showToast, setIsSensitivePage } = useAppState();
  const isSensitive = Boolean(problem.sensitive || isSeriousTopic(problem.topic));

  useEffect(() => {
    setIsSensitivePage(isSensitive);
    return () => setIsSensitivePage(false);
  }, [isSensitive, setIsSensitivePage]);

  // "Still a problem?" local queue control
  const [stillOpen, setStillOpen] = useState(false);
  const [stillVerdict, setStillVerdict] = useState<
    "yes_still_problem" | "fixed_now"
  >("yes_still_problem");
  const [stillProofUrl, setStillProofUrl] = useState("");
  const [stillNote, setStillNote] = useState("");
  const [stillSubmitted, setStillSubmitted] = useState(false);

  // Save & Report a mistake
  const [saved, setSaved] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportNote, setReportNote] = useState("");
  const [reportSubmitted, setReportSubmitted] = useState(false);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(
        `solvenation_saved_${problem.id}`,
      );
      if (stored === "1") setSaved(true);
    } catch {
      // Ignore storage access errors
    }
  }, [problem.id]);

  const handleStillSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (stillVerdict === "fixed_now" && !stillProofUrl.trim()) {
      showToast("Please paste a proof link when reporting 'Fixed now'.");
      return;
    }
    try {
      await fetch("/api/still-a-problem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          problemId: problem.id,
          problemTitle: problem.title,
          verdict: stillVerdict,
          proofUrl: stillProofUrl.trim() || undefined,
          note: stillNote.trim() || undefined,
        }),
      });
    } catch {
      // Ignore network errors in static mode
    }
    setStillSubmitted(true);
    setStillOpen(false);
    setStillProofUrl("");
    setStillNote("");
    showToast(
      stillVerdict === "fixed_now"
        ? "Saved to the local review queue for checking."
        : "Logged to the local review queue.",
    );
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      showToast("Link copied to clipboard.");
    } catch {
      showToast("Copy the link from your browser address bar.");
    }
  };

  const handleSave = () => {
    const next = !saved;
    setSaved(next);
    try {
      window.localStorage.setItem(
        `solvenation_saved_${problem.id}`,
        next ? "1" : "0",
      );
    } catch {
      // Ignore storage access errors
    }
    showToast(next ? "Saved to your browser." : "Removed from saved.");
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportNote.trim()) return;
    try {
      await fetch("/api/report-mistake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          problemId: problem.id,
          problemTitle: problem.title,
          note: reportNote.trim(),
        }),
      });
    } catch {
      // Ignore network errors
    }
    setReportSubmitted(true);
    setReportOpen(false);
    setReportNote("");
    showToast("Mistake report saved to the local queue for review.");
  };

  const checkedDateLabel = formatDate(problem.checkedAt ?? problem.createdAt);
  const approvedDateLabel = formatDate(
    problem.approvedAt ?? problem.publishedAt ?? problem.createdAt,
  );
  const publishedDateLabel = formatDate(
    problem.publishedAt ?? problem.createdAt,
  );
  const isAutoPublished = problem.reviewStatus === "auto";

  const stageDates = new Map<ProblemStatus, string>();
  for (const ev of problem.statusHistory) {
    stageDates.set(ev.status, formatDate(ev.date));
  }

  const currentStageIndex = Math.max(
    0,
    HONEST_TIMELINE_STAGES.indexOf(
      problem.status === "Stale" ? "Spotted" : problem.status,
    ),
  );

  const locationLabel =
    !problem.city || problem.city.toLowerCase() === "india"
      ? "Not specified in sources"
      : problem.city === problem.state || !problem.state
        ? problem.city
        : `${problem.city}, ${problem.state}`;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="mb-6">
        <Link
          href="/problems"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:text-primary-hover"
        >
          <span aria-hidden="true">&larr;</span>
          <span>All problems</span>
        </Link>
      </nav>

      {/* Main two-column layout */}
      <div className="grid gap-8 lg:grid-cols-[1.45fr_0.85fr] lg:items-start">
        {/* =================================================================
            LEFT COLUMN: Problem content (calm, zero tilt, readable)
           ================================================================= */}
        <div className="space-y-8">
          {/* Header */}
          <header className="rounded-[16px] border border-border bg-surface p-6 sm:p-8">
            <div className="flex flex-wrap items-center gap-2.5">
              {problem.recordType === "open_tender" && (
                <span className="inline-flex items-center rounded-full bg-sticker-lavender px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-on-sticker">
                  Open tender
                </span>
              )}
              <TopicTag topic={problem.topic} />
              <StatusPill status={problem.status} />
              <span className="text-sm font-medium text-text-2">
                {locationLabel}
              </span>
            </div>

            <h1 className="mt-4 font-serif text-3xl font-normal leading-tight tracking-tight text-text sm:text-4xl">
              {problem.title}
            </h1>

            <div className="mt-3 space-y-1 text-sm text-text-2">
              <p>
                Who pays:{" "}
                <strong className="font-semibold text-text">
                  Funder wanted
                </strong>{" "}
                &middot; Last checked{" "}
                <strong className="font-semibold text-text">
                  {checkedDateLabel}
                </strong>
              </p>
              <p className="text-xs text-text-2">
                {isAutoPublished ? (
                  <>
                    Auto-published on{" "}
                    <strong className="font-medium text-text">
                      {publishedDateLabel}
                    </strong>{" "}
                    from public sources. Not yet checked by a person.{" "}
                    <Link
                      href="/how-we-make-cards"
                      className="text-primary underline underline-offset-2"
                    >
                      How we make these cards
                    </Link>
                  </>
                ) : (
                  <>
                    Checked by a person on{" "}
                    <strong className="font-medium text-text">
                      {approvedDateLabel}
                    </strong>
                    .{" "}
                    <Link
                      href="/how-we-make-cards"
                      className="text-primary underline underline-offset-2"
                    >
                      How we make these cards
                    </Link>
                  </>
                )}
              </p>
            </div>

            {/* Calm "Fixed by others" proof section */}
            {(problem.status === "Fixed by others" ||
              problem.watchState === "fixed_by_others") && (
              <div className="mt-4 rounded-xl border border-border-strong bg-sunken p-4 text-sm">
                <p className="font-semibold text-text">
                  Fixed by others (solved independently)
                </p>
                <p className="mt-1 text-text-2">
                  {problem.fixedByOthersNote ??
                    "Confirmed solved outside Solvenation with public proof."}
                </p>
                {problem.fixedByOthersProofUrl && (
                  <a
                    href={problem.fixedByOthersProofUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-block text-xs font-semibold text-primary underline underline-offset-4"
                  >
                    View external proof
                  </a>
                )}
              </div>
            )}

            {/* Official Tender section when recordType === "open_tender" */}
            {problem.recordType === "open_tender" && problem.procurement && (
              <div className="mt-5 rounded-xl border border-border-strong bg-bg p-4 text-sm space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-primary">
                  Official Public Tender (Open tender)
                </p>
                {problem.procurement.authority && (
                  <p>
                    <strong className="font-semibold text-text">Authority:</strong>{" "}
                    {problem.procurement.authority}
                  </p>
                )}
                {problem.procurement.estimatedValueAsStated && (
                  <p>
                    <strong className="font-semibold text-text">Estimated value (as stated):</strong>{" "}
                    {problem.procurement.estimatedValueAsStated}
                  </p>
                )}
                {problem.procurement.deadline && (
                  <p>
                    <strong className="font-semibold text-text">Deadline:</strong>{" "}
                    {formatDate(problem.procurement.deadline)}
                  </p>
                )}
                {problem.procurement.documentLink && (
                  <p>
                    <a
                      href={problem.procurement.documentLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-cursor="source"
                      className="font-semibold text-primary underline underline-offset-4"
                    >
                      Open official tender notice
                    </a>
                  </p>
                )}
                <p className="text-xs text-text-2 pt-1">
                  Solvenation lists public software tenders for visibility only and never awards government contracts. Submit bids only via the official portal.
                </p>
              </div>
            )}

            {/* Summary (calm prose, >=16px) */}
            <p className="mt-5 text-base leading-relaxed text-text">
              {problem.summary}
            </p>

            {/* Free one-line idea */}
            <div className="mt-6 rounded-xl border border-border bg-bg p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-primary">
                What could be built
              </p>
              <p className="mt-1.5 text-base font-medium text-text">
                {problem.oneLineIdea}
              </p>
            </div>

            {/* Utility actions + Coming soon Me too + Report a mistake */}
            <div className="mt-6 space-y-4 border-t border-border pt-5">
              <div className="flex flex-wrap items-center gap-2.5">
                <span
                  className="inline-flex items-center gap-2 rounded-full border border-border bg-sunken px-4 py-2 text-sm font-medium text-text-2"
                  title="Me too voting is coming soon"
                >
                  <span>Me too</span>
                  <span className="rounded-full bg-surface px-2 py-0.5 text-[11px] font-semibold text-text-2">
                    Coming soon
                  </span>
                </span>

                <button
                  type="button"
                  onClick={handleShare}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-bg px-3.5 py-2 text-sm font-medium text-text-2 hover:text-text cursor-pointer"
                >
                  Share
                </button>

                <button
                  type="button"
                  onClick={handleSave}
                  aria-pressed={saved}
                  className={[
                    "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-medium cursor-pointer",
                    saved
                      ? "border-primary bg-primary-tint text-primary"
                      : "border-border bg-bg text-text-2 hover:text-text",
                  ].join(" ")}
                >
                  {saved ? "Saved" : "Save"}
                </button>

                <div className="ml-auto flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setReportNote("Wrong or outdated official contact: ");
                      setReportOpen(true);
                    }}
                    className="text-sm font-medium text-text-2 underline decoration-border-strong underline-offset-4 hover:text-text cursor-pointer"
                  >
                    Report wrong contact
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportOpen((prev) => !prev)}
                    aria-expanded={reportOpen}
                    className="text-sm font-medium text-text-2 underline decoration-border-strong underline-offset-4 hover:text-text cursor-pointer"
                  >
                    {reportSubmitted ? "Mistake reported" : "Report a mistake"}
                  </button>
                </div>
              </div>

              {/* Calm inline "Report a mistake" form */}
              {reportOpen && (
                <form
                  onSubmit={handleReportSubmit}
                  className="rounded-xl border border-border bg-bg p-4"
                >
                  <p className="text-sm font-semibold text-text">
                    Report a mistake on this card
                  </p>
                  <p className="mt-1 text-xs text-text-2">
                    Tell us if a summary is inaccurate, a source link is broken,
                    or this issue is out of date. Saved to a local queue file
                    for review.
                  </p>
                  <textarea
                    rows={2}
                    value={reportNote}
                    onChange={(e) => setReportNote(e.target.value)}
                    placeholder="What looks wrong?"
                    required
                    className="mt-2.5 w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
                  />
                  <div className="mt-2.5 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setReportOpen(false)}
                      className="rounded-full px-3 py-1.5 text-xs font-semibold text-text-2 hover:text-text cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
                    >
                      Send report
                    </button>
                  </div>
                </form>
              )}

              {/* Calm "Still a problem?" local queue control */}
              <div className="rounded-xl border border-border bg-bg p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-text">
                      Still a problem?
                    </p>
                    <p className="text-xs text-text-2">
                      Know if this has already been fixed? Submissions go to our
                      local review queue with your proof link.
                    </p>
                  </div>
                  {!stillSubmitted ? (
                    <button
                      type="button"
                      onClick={() => setStillOpen((prev) => !prev)}
                      className="rounded-full border border-border-strong bg-surface px-3.5 py-1.5 text-xs font-semibold text-text hover:bg-sunken cursor-pointer"
                    >
                      {stillOpen ? "Close" : "Update status"}
                    </button>
                  ) : (
                    <span className="rounded-full bg-primary-tint px-3 py-1 text-xs font-semibold text-primary">
                      Logged to local queue
                    </span>
                  )}
                </div>

                {stillOpen && (
                  <form
                    onSubmit={handleStillSubmit}
                    className="space-y-3 border-t border-border pt-3"
                  >
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setStillVerdict("yes_still_problem")}
                        aria-pressed={stillVerdict === "yes_still_problem"}
                        className={[
                          "rounded-full border px-3.5 py-1.5 text-xs font-semibold cursor-pointer",
                          stillVerdict === "yes_still_problem"
                            ? "border-primary bg-primary text-on-primary"
                            : "border-border bg-surface text-text",
                        ].join(" ")}
                      >
                        Yes, still a problem
                      </button>
                      <button
                        type="button"
                        onClick={() => setStillVerdict("fixed_now")}
                        aria-pressed={stillVerdict === "fixed_now"}
                        className={[
                          "rounded-full border px-3.5 py-1.5 text-xs font-semibold cursor-pointer",
                          stillVerdict === "fixed_now"
                            ? "border-money bg-money-tint text-money"
                            : "border-border bg-surface text-text",
                        ].join(" ")}
                      >
                        Fixed now (proof link required)
                      </button>
                    </div>

                    {stillVerdict === "fixed_now" && (
                      <input
                        type="url"
                        required
                        value={stillProofUrl}
                        onChange={(e) => setStillProofUrl(e.target.value)}
                        placeholder="Paste proof link (https://...)"
                        className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-text focus:border-primary focus:outline-none"
                      />
                    )}

                    <input
                      type="text"
                      value={stillNote}
                      onChange={(e) => setStillNote(e.target.value)}
                      placeholder="Short note (optional)"
                      className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-text focus:border-primary focus:outline-none"
                    />

                    <button
                      type="submit"
                      className="rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-on-primary cursor-pointer"
                    >
                      Save to local queue
                    </button>
                  </form>
                )}
              </div>
            </div>
          </header>

          {/* Honest Status Timeline */}
          <section className="rounded-[16px] border border-border bg-surface p-6">
            <h2 className="font-serif text-2xl font-normal text-text">
              Status timeline
            </h2>
            <ol className="mt-5 grid gap-3 sm:grid-cols-3">
              {HONEST_TIMELINE_STAGES.map((stage, idx) => {
                const reached = idx <= currentStageIndex;
                const isCurrent =
                  problem.status !== "Stale" && idx === currentStageIndex;
                const date = stageDates.get(stage);

                return (
                  <li
                    key={stage}
                    className={[
                      "relative flex flex-col rounded-xl border p-3",
                      isCurrent
                        ? "border-primary bg-primary-tint"
                        : reached
                          ? "border-border bg-bg"
                          : "border-border bg-bg opacity-55",
                    ].join(" ")}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={[
                          "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                          reached
                            ? "bg-primary text-on-primary"
                            : "bg-sunken text-text-2",
                        ].join(" ")}
                      >
                        {reached ? "✓" : idx + 1}
                      </span>
                      <span className="text-xs font-semibold leading-tight text-text">
                        {stage}
                      </span>
                    </div>
                    <span className="mt-2 text-[11px] font-medium text-text-2">
                      {date ?? (reached ? approvedDateLabel : "Not yet")}
                    </span>
                  </li>
                );
              })}
            </ol>
            {problem.status === "Stale" && (
              <p className="mt-3 text-sm font-medium text-text-2">
                Marked Stale — no new public source or report in over 60 days.
              </p>
            )}
          </section>

          {/* Detailed "What could be built" sectioned card */}
          <WhatCouldBeBuiltCard
            brief={problem.whatCouldBeBuilt}
            oneLineIdea={problem.oneLineIdea}
            checkedOnDate={
              isAutoPublished
                ? (problem.publishedAt ?? problem.createdAt)
                : (problem.approvedAt ?? problem.publishedAt ?? problem.createdAt)
            }
            reviewStatus={problem.reviewStatus}
          />

          {/* Location (as reported) & Official contact */}
          <div className="grid gap-6 md:grid-cols-2">
            {/* Location (as reported) */}
            <section className="rounded-[16px] border border-border bg-surface p-6">
              <h2 className="font-serif text-xl font-normal text-text">
                Location (as reported)
              </h2>
              {problem.location &&
              problem.location.text &&
              problem.location.text !== "Not specified in sources" ? (
                <div className="mt-3 space-y-2.5 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-semibold text-text">
                      {problem.location.text}
                    </span>
                    {problem.location.level && (
                      <span className="rounded-full border border-border bg-sunken px-2.5 py-0.5 text-xs font-semibold capitalize text-text-2">
                        {problem.location.level} level
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-semibold">
                    {problem.location.sourceUrl && (
                      <a
                        href={problem.location.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-cursor="source"
                        className="text-primary underline decoration-border-strong underline-offset-4 hover:text-primary-hover"
                      >
                        View source
                      </a>
                    )}
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                        `${problem.location.text}, India`,
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-cursor="source"
                      className="text-primary underline decoration-border-strong underline-offset-4 hover:text-primary-hover"
                    >
                      Open in Maps
                    </a>
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-sm text-text-2">
                  Not specified in sources
                </p>
              )}
            </section>

            {/* Official institutional contact */}
            <section className="rounded-[16px] border border-border bg-surface p-6">
              <h2 className="font-serif text-xl font-normal text-text">
                Official contact
              </h2>
              {problem.officialContact ? (
                <div className="mt-3 space-y-2 text-sm text-text">
                  <p className="font-semibold text-text">
                    {problem.officialContact.orgName}
                  </p>
                  {problem.officialContact.role && (
                    <p className="text-xs text-text-2">
                      {problem.officialContact.role}
                    </p>
                  )}
                  <div className="space-y-1 pt-1 text-sm">
                    {problem.officialContact.phone && (
                      <p>
                        Phone:{" "}
                        <a
                          href={`tel:${problem.officialContact.phone.replace(/\s+/g, "")}`}
                          className="font-medium text-primary underline underline-offset-4"
                        >
                          {problem.officialContact.phone}
                        </a>
                      </p>
                    )}
                    {problem.officialContact.email && (
                      <p>
                        Email:{" "}
                        <a
                          href={`mailto:${problem.officialContact.email}`}
                          className="font-medium text-primary underline underline-offset-4"
                        >
                          {problem.officialContact.email}
                        </a>
                      </p>
                    )}
                    {problem.officialContact.website && (
                      <p>
                        Website:{" "}
                        <a
                          href={problem.officialContact.website}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-cursor="source"
                          className="font-medium text-primary underline underline-offset-4"
                        >
                          {problem.officialContact.website}
                        </a>
                      </p>
                    )}
                    {problem.officialContact.address && (
                      <p className="text-text-2">
                        Address: {problem.officialContact.address}
                      </p>
                    )}
                  </div>
                  <p className="pt-2 text-xs text-text-2">
                    From{" "}
                    <a
                      href={problem.officialContact.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-cursor="source"
                      className="font-semibold text-primary underline underline-offset-4"
                    >
                      official page
                    </a>{" "}
                    &middot; verified{" "}
                    {formatDate(problem.officialContact.verifiedAt)}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setReportNote("Wrong or outdated official contact: ");
                      setReportOpen(true);
                    }}
                    className="pt-1 text-xs font-medium text-text-2 underline decoration-border-strong underline-offset-4 hover:text-text cursor-pointer"
                  >
                    Report wrong contact
                  </button>
                </div>
              ) : (
                <div className="mt-3 space-y-2 text-sm text-text-2">
                  <p>No official contact found yet</p>
                  <button
                    type="button"
                    onClick={() => {
                      setReportNote("Wrong or missing official contact: ");
                      setReportOpen(true);
                    }}
                    className="text-xs font-medium text-text-2 underline decoration-border-strong underline-offset-4 hover:text-text cursor-pointer"
                  >
                    Report wrong contact
                  </button>
                </div>
              )}
            </section>
          </div>

          {/* Evidence: numbered source citations */}
          <section className="rounded-[16px] border border-border bg-surface p-6">
            <h2 className="font-serif text-2xl font-normal text-text">
              Evidence &amp; sources
            </h2>
            <p className="mt-1 text-sm text-text-2">
              Every problem links directly to its original public sources.
            </p>
            <ol className="mt-4 space-y-3">
              {problem.sources.map((source, idx) => {
                const href = source.finalUrl || source.url;
                return (
                  <li
                    key={source.id}
                    className="flex items-start gap-3.5 rounded-xl border border-border bg-bg p-4"
                  >
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sunken text-xs font-bold text-text">
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={[
                            "inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide",
                            SOURCE_BADGE_STYLES[source.type] ??
                              "bg-sunken text-text",
                          ].join(" ")}
                        >
                          {source.type}
                        </span>
                        <span className="text-xs font-semibold text-text">
                          {source.publisher}
                        </span>
                        <span className="text-xs text-text-2">
                          &middot; {formatDate(source.date)}
                        </span>
                        {source.linkOk === false && (
                          <span className="rounded-full border border-money bg-money-tint px-2 py-0.5 text-[11px] font-semibold text-money">
                            link may be broken
                          </span>
                        )}
                      </div>
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-cursor="source"
                        title="Opens original article in a new tab"
                        className="mt-1.5 inline-flex items-center gap-1.5 text-base font-medium text-text underline decoration-border-strong underline-offset-4 hover:text-primary"
                      >
                        <span>{source.title}</span>
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-label="opens original article"
                          className="shrink-0 text-text-2"
                        >
                          <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                          <polyline points="15 3 21 3 21 9" />
                          <line x1="10" y1="14" x2="21" y2="3" />
                        </svg>
                      </a>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>

          {/* What counts as fixed checklist */}
          <section className="rounded-[16px] border border-border bg-surface p-6">
            <h2 className="font-serif text-2xl font-normal text-text">
              What counts as fixed
            </h2>
            <p className="mt-1 text-sm text-text-2">
              Draft 3-item checklist to be confirmed before any build starts.
            </p>
            <ul className="mt-4 space-y-3">
              {problem.whatCountsAsFixed.map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-3 rounded-xl border border-border bg-bg p-3.5"
                >
                  <span
                    aria-hidden="true"
                    className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-border-strong bg-surface text-xs font-bold text-text-2"
                  >
                    {idx + 1}
                  </span>
                  <span className="text-base leading-relaxed text-text">
                    {item}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* =================================================================
            RIGHT COLUMN: Calm Coming Soon panels (Funding & Applications)
           ================================================================= */}
        <aside className="space-y-6 lg:sticky lg:top-24">
          {/* Funding panel — Coming soon */}
          <section className="rounded-[16px] border border-border bg-surface p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif text-xl font-normal text-text">
                Funding
              </h2>
              <span className="rounded-full border border-border bg-sunken px-2.5 py-0.5 text-xs font-semibold text-text-2">
                Coming soon
              </span>
            </div>

            <div className="mt-4 rounded-xl border border-border bg-bg p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-text-2">
                Who pays
              </p>
              <p className="mt-1 text-base font-semibold text-text">
                Funder wanted
              </p>
            </div>

            <p className="mt-3 text-sm leading-relaxed text-text-2">
              Funding is not open yet. When it launches, money will be held
              safely and released step by step only when work is approved.
            </p>

            <button
              type="button"
              disabled
              className="mt-4 w-full rounded-full border border-border bg-sunken px-4 py-2.5 text-sm font-semibold text-text-2 cursor-not-allowed"
            >
              Fund this problem — Coming soon
            </button>
          </section>

          {/* Builder action panel — Coming soon */}
          <section className="rounded-[16px] border border-border bg-surface p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif text-xl font-normal text-text">
                Build a fix
              </h2>
              <span className="rounded-full border border-border bg-sunken px-2.5 py-0.5 text-xs font-semibold text-text-2">
                Coming soon
              </span>
            </div>

            <p className="mt-3 text-sm leading-relaxed text-text-2">
              Builder claims and applications are not live yet. Soon, local
              builders will be able to apply or take problems up directly from
              this page.
            </p>

            <button
              type="button"
              disabled
              className="mt-4 w-full rounded-full border border-border bg-sunken px-4 py-2.5 text-sm font-semibold text-text-2 cursor-not-allowed"
            >
              Take this up / Apply — Coming soon
            </button>

            <p className="mt-3 text-xs text-text-2">
              Messages happen on Solvenation. Contact details stay private
              unless both sides agree.
            </p>
          </section>
        </aside>
      </div>

      {/* Similar problems */}
      {similarProblems.length > 0 && (
        <section className="mt-14 border-t border-border pt-10">
          <h2 className="font-serif text-2xl font-normal text-text sm:text-3xl">
            Similar problems
          </h2>
          <div className="mt-6 grid gap-5 md:grid-cols-3">
            {similarProblems.map((item, idx) => (
              <FadeUp key={item.id} delayMs={idx * 70}>
                <Link
                  href={`/problems/${item.id}`}
                  data-cursor="card"
                  className="group block h-full rounded-[16px]"
                >
                  <article className="flex h-full flex-col overflow-hidden rounded-[16px] border border-border bg-surface transition-transform duration-200 ease-out group-hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-y-0">
                    <div
                      className={[
                        "flex items-center justify-between px-4 py-2.5 text-xs font-semibold",
                        getTopicStickerClass(item.topic),
                      ].join(" ")}
                    >
                      <span>{item.topic}</span>
                      <span>{item.city}</span>
                    </div>
                    <div className="flex flex-1 flex-col p-4">
                      <StatusPill status={item.status} />
                      <h3 className="mt-2.5 font-serif text-lg font-normal leading-snug text-text group-hover:text-primary">
                        {item.title}
                      </h3>
                      <p className="mt-auto pt-3 text-xs text-text-2">
                        Funder wanted &middot; Last checked{" "}
                        {formatDate(item.checkedAt ?? item.createdAt)}
                      </p>
                    </div>
                  </article>
                </Link>
              </FadeUp>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
