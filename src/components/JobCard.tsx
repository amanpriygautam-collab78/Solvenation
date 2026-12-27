"use client";

import { useState } from "react";
import { formatInr } from "@/lib/format";
import type { Job } from "@/types";
import { FadeUp } from "./FadeUp";

function postedLabel(postedAt: string | null): string {
  if (!postedAt) return "Date not given";
  const days = Math.max(
    0,
    Math.floor((Date.now() - new Date(postedAt).getTime()) / 86_400_000),
  );
  if (days === 0) return "Posted today";
  if (days === 1) return "Posted yesterday";
  return `Posted ${days} days ago`;
}

function salaryLabel(job: Job): string | null {
  if (job.salaryText) return job.salaryText;
  const { salaryMin: min, salaryMax: max } = job;
  if (!min && !max) return null;
  const range =
    min && max && min !== max
      ? `${formatInr(min)} – ${formatInr(max)}`
      : formatInr((min ?? max) as number);
  return `${range} a year`;
}

/** Why this job is in the list: the routine tasks, and the words from the ad that name them. */
function RoutineWork({ job, taskLabels }: { job: Job; taskLabels: Map<string, string> }) {
  if (!job.automation) return null;
  const title = job.title.toLowerCase();
  const fromAd = job.automation.evidence.filter((words) => !title.includes(words.toLowerCase()));
  return (
    <div className="mt-4 rounded-xl border border-border bg-bg px-3.5 py-2.5">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-text-2">
        {job.automation.level === "most"
          ? "Most of this work looks routine"
          : "Part of this work looks routine"}
      </p>
      <p className="mt-0.5 text-sm font-medium text-text">
        {job.automation.tasks.map((key) => taskLabels.get(key)).join(", ")}
      </p>
      {fromAd.length > 0 && (
        <p className="mt-1 text-sm text-text-2">The ad says: {fromAd.slice(0, 4).join(", ")}</p>
      )}
    </div>
  );
}

export function JobCard({
  job,
  delayMs,
  taskLabels,
  alsoIn,
  isSample,
  canReport,
}: {
  job: Job;
  /** Other places where the same company hires for the same work. */
  alsoIn: string[];
  isSample: boolean;
  canReport: boolean;
  delayMs: number;
  taskLabels: Map<string, string>;
}) {
  const [report, setReport] = useState<"idle" | "sending" | "done" | "error">("idle");
  const where = job.area ?? `Across ${job.city}`;
  const salary = salaryLabel(job);

  async function reportClosed() {
    setReport("sending");
    try {
      const res = await fetch("/api/job-closed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId: job.id }),
      });
      setReport(res.ok ? "done" : "error");
    } catch {
      setReport("error");
    }
  }

  return (
    <FadeUp delayMs={delayMs}>
      <article className="flex h-full flex-col overflow-hidden rounded-[16px] border border-border bg-surface">
        <div className="flex items-center justify-between gap-2 border-b border-border bg-sunken px-5 py-3">
          <span className="truncate text-xs font-semibold text-text">{where}</span>
          {job.jobType && (
            <span className="shrink-0 rounded-full bg-sticker-sky px-2.5 py-0.5 text-xs font-semibold text-on-sticker">
              {job.jobType}
            </span>
          )}
        </div>

        <div className="flex flex-1 flex-col p-5">
          <h3 className="font-serif text-xl font-normal leading-snug text-text">
            {job.title}
          </h3>
          <p className="mt-1 text-sm font-medium text-text-2">{job.company}</p>

          <RoutineWork job={job} taskLabels={taskLabels} />

          <dl className="mt-3 space-y-1 text-sm text-text-2">
            <div>
              <dt className="sr-only">Posted</dt>
              <dd>{postedLabel(job.postedAt)}</dd>
            </div>
            {salary && (
              <div>
                <dt className="sr-only">Pay</dt>
                <dd className="font-medium text-text">{salary}</dd>
              </div>
            )}
            {alsoIn.length > 0 && (
              <div>
                <dt className="inline">Also open in: </dt>
                <dd className="inline font-medium text-text">{alsoIn.join(", ")}</dd>
              </div>
            )}
          </dl>

          {job.statusNote && (
            <p className="mt-3 rounded-xl border border-border bg-bg px-3 py-2 text-xs font-medium text-text-2">
              {job.statusNote}
            </p>
          )}

          <div className="mt-auto space-y-3 pt-4">
            <div className="flex flex-wrap items-center gap-3 border-t border-border pt-3.5">
              {isSample ? (
                <span className="py-2 text-sm font-semibold text-text-2">Sample job, no link</span>
              ) : (
                <>
                  <a
                    href={job.applyUrl}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="btn-chunky rounded-full border border-primary-hover bg-primary px-4 py-2 text-sm font-semibold text-on-primary hover:bg-primary-hover"
                  >
                    Apply
                    <span className="sr-only"> for {job.title} (opens in a new tab)</span>
                  </a>
                  {!canReport ? null : report === "done" ? (
                    <span className="text-xs font-medium text-text-2" role="status">
                      Thanks. We&apos;ll check it.
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={reportClosed}
                      disabled={report === "sending"}
                      className="cursor-pointer text-xs font-semibold text-text-2 underline decoration-border-strong underline-offset-4 hover:text-text disabled:cursor-wait"
                    >
                      {report === "error" ? "Could not send. Try again?" : "This job is closed"}
                    </button>
                  )}
                </>
              )}
            </div>
            {/* The job sites require this label. Adzuna asks for at least 116 x 23 pixels, so keep the minimum size. */}
            <p className="flex flex-wrap items-center gap-2 text-sm text-text-2">
              {job.attributionUrl ? (
                <a
                  href={job.attributionUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[28px] min-w-[120px] items-center justify-center rounded-full border border-border-strong bg-bg px-3 font-semibold text-text hover:bg-sunken"
                >
                  {job.attribution}
                </a>
              ) : (
                <span className="inline-flex min-h-[28px] items-center">{job.attribution}</span>
              )}
              {job.publisher && <span>· {job.publisher}</span>}
            </p>
          </div>
        </div>
      </article>
    </FadeUp>
  );
}
