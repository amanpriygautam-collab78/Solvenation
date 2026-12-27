"use client";

import { useState } from "react";
import { formatIndianNumber } from "@/lib/format";
import type { JobTask } from "@/types";

export interface TaskCount extends JobTask {
  jobs: number;
  companies: number;
}

const FIRST_ON_PHONE = 3;
const FIRST_ON_DESKTOP = 6;

function countLabel(task: TaskCount): string {
  const jobs = `${formatIndianNumber(task.jobs)} ${task.jobs === 1 ? "job" : "jobs"}`;
  if (task.companies === 0) return jobs;
  return `${jobs} at ${formatIndianNumber(task.companies)} ${task.companies === 1 ? "company" : "companies"}`;
}

/** One card for every kind of routine work, with what could be built for it. A click filters the job list. */
export function JobTaskCards({
  tasks,
  active,
  onSelect,
}: {
  tasks: TaskCount[];
  active: string;
  onSelect: (key: string | null) => void;
}) {
  const [showAll, setShowAll] = useState(false);

  return (
    <section aria-labelledby="kinds-of-work" className="mx-auto max-w-7xl px-4 pb-8 sm:px-6">
      <h2 id="kinds-of-work" className="font-serif text-2xl font-normal text-text">
        Pick a kind of work
      </h2>
      <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tasks.map((task, i) => {
          const selected = task.key === active;
          // Phones show 3 cards first and bigger screens show 6. The selected card always stays.
          const hidden =
            showAll || selected || i < FIRST_ON_PHONE
              ? ""
              : i < FIRST_ON_DESKTOP
                ? "hidden sm:block"
                : "hidden";
          return (
            <li key={task.key} className={hidden}>
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => onSelect(selected ? null : task.key)}
                className={[
                  "flex h-full w-full cursor-pointer flex-col rounded-[16px] border bg-surface p-5 text-left transition-transform duration-200 ease-out hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0",
                  selected ? "border-primary ring-2 ring-primary" : "border-border",
                ].join(" ")}
              >
                <span className="font-serif text-xl leading-snug text-text">{task.label}</span>
                <span className="mt-2 self-start rounded-full bg-sticker-marigold px-2.5 py-0.5 text-sm font-semibold text-on-sticker">
                  {countLabel(task)}
                </span>
                <span className="mt-3 block w-full rounded-xl border border-border bg-bg px-3.5 py-2.5">
                  <span className="block text-[11px] font-semibold uppercase tracking-wide text-text-2">
                    What could be built
                  </span>
                  <span className="mt-0.5 block text-sm font-medium text-text">{task.idea}</span>
                </span>
                <span className="mt-auto pt-3 text-sm font-semibold text-primary underline decoration-border-strong underline-offset-4">
                  {selected ? "✓ Showing these jobs. Show all kinds" : "Show these jobs"}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {!showAll && tasks.length > FIRST_ON_PHONE && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className={[
            "btn-chunky mt-5 cursor-pointer rounded-full border border-border-strong bg-surface px-5 py-2.5 text-sm font-semibold text-text hover:bg-sunken",
            tasks.length <= FIRST_ON_DESKTOP ? "sm:hidden" : "",
          ].join(" ")}
        >
          See all {tasks.length} kinds of work
        </button>
      )}
    </section>
  );
}
