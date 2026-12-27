"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { formatIndianNumber } from "@/lib/format";
import { formatDate } from "@/lib/formatDate";
import type { Job, JobsData } from "@/types";
import { Buddy } from "./Buddy";
import { JobCard } from "./JobCard";
import { JobTaskCards, type TaskCount } from "./JobTaskCards";

const SELECT_CLASS =
  "rounded-full border border-border bg-surface px-3.5 py-2 text-sm font-medium text-text cursor-pointer";
const EMPTY_CLASS =
  "mt-10 flex flex-col items-center justify-center rounded-[16px] border border-border bg-surface px-6 py-14 text-center";

/** The jobs module writes this when the ad does not name the company. */
const NO_COMPANY = "Company not disclosed";

/** Show this many jobs first; "Show more jobs" adds the same number again. */
const PAGE_SIZE = 30;

const NO_FILTERS = { q: null, city: null, area: null, task: null, level: null };

/** Open jobs first, then the most routine work, then the newest. */
function bestFirst(a: Job, b: Job): number {
  const open = (j: Job) => (j.status === "active" ? 0 : 1);
  const routine = (j: Job) => (j.automation ? (j.automation.level === "most" ? 0 : 1) : 2);
  return open(a) - open(b) || routine(a) - routine(b) || (b.postedAt ?? "").localeCompare(a.postedAt ?? "");
}

interface JobGroup {
  job: Job;
  alsoIn: string[];
}

const placeOf = (j: Job) => j.locality ?? j.city;

/** The same work at the same company becomes one card. The first (best) job of the list is shown. */
function groupRepeats(jobs: Job[]): JobGroup[] {
  const groups = new Map<string, JobGroup>();
  for (const job of jobs) {
    const key = job.groupKey ?? job.id;
    const group = groups.get(key);
    if (!group) groups.set(key, { job, alsoIn: [] });
    else if (placeOf(job) !== placeOf(group.job) && !group.alsoIn.includes(placeOf(job)))
      group.alsoIn.push(placeOf(job));
  }
  return Array.from(groups.values());
}

/** Take one from each kind in turn, so that ten similar jobs do not stand next to each other. */
function mixKinds(groups: JobGroup[], kindOf: (j: Job) => string): JobGroup[] {
  const kinds = new Map<string, JobGroup[]>();
  for (const g of groups) kinds.set(kindOf(g.job), [...(kinds.get(kindOf(g.job)) ?? []), g]);
  const rows = Array.from(kinds.values());
  const longest = Math.max(0, ...rows.map((row) => row.length));
  return Array.from({ length: longest }, (_, i) => rows.flatMap((row) => row[i] ?? [])).flat();
}

export function JobsBoardClient({ data }: { data: JobsData }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const query = searchParams.get("q") ?? "";
  const city = searchParams.get("city") ?? "";
  const area = searchParams.get("area") ?? "";
  const taskParam = searchParams.get("task") ?? "";
  const task = data.tasks.some((t) => t.key === taskParam) ? taskParam : "";
  const onlyMost = searchParams.get("level") === "most";

  // This page is only for jobs with work that software could do.
  const pool = useMemo(() => data.jobs.filter((j) => j.automation), [data.jobs]);
  const taskLabels = useMemo(() => new Map(data.tasks.map((t) => [t.key, t.label])), [data.tasks]);

  const cities = useMemo(
    () => Array.from(new Set(pool.map((j) => j.city))).sort((a, b) => a.localeCompare(b)),
    [pool],
  );
  // The city of the chosen area, for the jobs that only name the city.
  const areaCity = city || pool.find((j) => j.locality === area)?.city || "";

  // Areas with at least one job in this view, for the chosen city (or all cities).
  const areaOptions = useMemo(() => {
    const counts = new Map<string, number>(area ? [[area, 0]] : []);
    for (const j of pool) {
      if (!j.locality || (city && j.city !== city)) continue;
      if (task && !j.automation?.tasks.includes(task)) continue;
      counts.set(j.locality, (counts.get(j.locality) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [pool, city, area, task]);

  const updateParams = useCallback(
    (updates: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(updates)) {
        if (!value) next.delete(key);
        else next.set(key, value);
      }
      const qs = next.toString();
      router.replace(qs ? `/jobs?${qs}` : "/jobs", { scroll: false });
    },
    [router, searchParams],
  );

  const clearFilters = () => updateParams(NO_FILTERS);
  const hasFilters = Boolean(query || city || area || task || onlyMost);

  const selectTask = (key: string | null) => {
    updateParams({ task: key });
    if (!key) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document
      .getElementById("job-list")
      ?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
  };

  // Every filter except the kind of work, so that the cards can show how many jobs each kind has.
  const matching = useMemo(() => {
    const q = query.trim().toLowerCase();
    return pool.filter((j) => {
      if (q && !`${j.title} ${j.company} ${j.locationText} ${j.categoryLabel ?? ""}`.toLowerCase().includes(q))
        return false;
      if (city && j.city !== city) return false;
      if (area && j.locality !== area && !(j.isCityWide && j.city === areaCity)) return false;
      if (onlyMost && j.automation?.level !== "most") return false;
      return true;
    });
  }, [pool, query, city, area, areaCity, onlyMost]);

  const taskCounts = useMemo<TaskCount[]>(() => {
    return data.tasks
      .map((t) => {
        const jobs = matching.filter((j) => j.automation?.tasks.includes(t.key));
        const companies = new Set(
          jobs.filter((j) => j.company !== NO_COMPANY).map((j) => j.company.toLowerCase()),
        );
        return { ...t, jobs: groupRepeats(jobs).length, companies: companies.size };
      })
      .filter((t) => t.jobs > 0 || t.key === task)
      .sort((a, b) => b.jobs - a.jobs || b.companies - a.companies);
  }, [data.tasks, matching, task]);

  // In the chosen area first, then jobs where only the city is known.
  const { shown, inAreaCount } = useMemo(() => {
    const list = matching
      .filter((j) => !task || j.automation?.tasks.includes(task))
      .sort((a, b) => Number(b.locality === area) - Number(a.locality === area) || bestFirst(a, b));
    const mix = (groups: JobGroup[]) =>
      mixKinds(groups, (j) => (task ? j.title.toLowerCase() : (j.automation?.tasks[0] ?? "")));
    const groups = groupRepeats(list);
    if (!area) return { shown: mix(groups), inAreaCount: 0 };
    const inArea = groups.filter((g) => g.job.locality === area);
    return {
      shown: [...mix(inArea), ...mix(groups.filter((g) => g.job.isCityWide))],
      inAreaCount: inArea.length,
    };
  }, [matching, task, area]);
  const total = useMemo(() => groupRepeats(pool).length, [pool]);

  const [limit, setLimit] = useState(PAGE_SIZE);
  useEffect(() => setLimit(PAGE_SIZE), [searchParams]);
  const inArea = shown.slice(0, Math.min(limit, inAreaCount));
  const cityWide = shown.slice(inAreaCount, limit);

  const grid = (groups: JobGroup[], className = "mt-4") => (
    <div className={`${className} grid gap-6 md:grid-cols-2 lg:grid-cols-3`}>
      {groups.map(({ job, alsoIn }, i) => (
        <JobCard
          key={job.id}
          job={job}
          alsoIn={alsoIn}
          isSample={data.isSample}
          canReport={data.canReport}
          delayMs={Math.min(i * 50, 250)}
          taskLabels={taskLabels}
        />
      ))}
    </div>
  );

  return (
    <div className="pb-12">
      <div className="mx-auto max-w-7xl px-4 pt-10 pb-6 sm:px-6">
        <h1 className="max-w-4xl text-balance font-serif text-4xl font-normal tracking-tight text-text sm:text-5xl">
          Local jobs with work that software could do
        </h1>
        <p className="mt-2 max-w-2xl text-base text-text-2">
          These openings in Mumbai, Thane and Navi Mumbai ask for routine work, like typing data or answering the same
          questions. When many places hire for the same work, one app could help them all.
        </p>
        {data.isSample && (
          <p className="mt-3 w-fit rounded-full border border-border-strong bg-sunken px-3 py-1 text-sm font-semibold text-text">
            Sample jobs, not real openings
          </p>
        )}
        {data.generatedAt && (
          <p className="mt-2 text-sm text-text-2">Updated {formatDate(data.generatedAt)}</p>
        )}
      </div>

      {taskCounts.length > 0 && <JobTaskCards tasks={taskCounts} active={task} onSelect={selectTask} />}

      <div
        id="job-list"
        className="scroll-mt-[61px] border-y border-border bg-bg sm:sticky sm:top-[61px] sm:z-30"
      >
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2.5 px-4 py-3.5 sm:px-6">
          <label className="relative min-w-[210px] flex-1">
            <span className="sr-only">Search jobs</span>
            <input
              type="search"
              value={query}
              onChange={(e) => updateParams({ q: e.target.value })}
              placeholder="Search jobs or companies..."
              className="w-full rounded-full border border-border bg-surface py-2 px-4 text-sm text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
            />
          </label>

          <label className="inline-flex items-center">
            <span className="sr-only">City</span>
            <select
              value={city}
              onChange={(e) => updateParams({ city: e.target.value, area: null })}
              className={SELECT_CLASS}
            >
              <option value="">All cities</option>
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>

          <label className="inline-flex items-center">
            <span className="sr-only">Area</span>
            <select
              value={area}
              onChange={(e) => updateParams({ area: e.target.value })}
              className={SELECT_CLASS}
            >
              <option value="">All areas</option>
              {areaOptions.map(([name, count]) => (
                <option key={name} value={name}>
                  {name} ({count})
                </option>
              ))}
            </select>
          </label>

          <label className="inline-flex items-center">
            <span className="sr-only">How much of the work looks routine</span>
            <select
              value={onlyMost ? "most" : ""}
              onChange={(e) => updateParams({ level: e.target.value })}
              className={SELECT_CLASS}
            >
              <option value="">Any routine work</option>
              <option value="most">Mostly routine work</option>
            </select>
          </label>

          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="cursor-pointer text-xs font-semibold text-primary underline decoration-border-strong underline-offset-4 hover:text-primary-hover"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
        {pool.length === 0 ? (
          <div className={EMPTY_CLASS}>
            <Buddy mood="sleepy" size={128} />
            <h2 className="mt-4 font-serif text-2xl font-normal text-text">
              No jobs here yet. Check back soon.
            </h2>
            <p className="mt-2 max-w-md text-base text-text-2">
              We add new openings every day.
            </p>
          </div>
        ) : shown.length === 0 ? (
          <div className={EMPTY_CLASS}>
            <Buddy mood="confused" size={128} />
            <h2 className="mt-4 font-serif text-2xl font-normal text-text">
              No jobs match these filters.
            </h2>
            <button
              type="button"
              onClick={clearFilters}
              className="btn-chunky mt-6 cursor-pointer rounded-full border border-border-strong bg-bg px-5 py-2.5 text-sm font-semibold text-text hover:bg-sunken"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <p className="text-sm font-medium text-text-2" aria-live="polite">
                Showing <strong className="font-semibold text-text">{shown.length}</strong> of{" "}
                {formatIndianNumber(total)} {total === 1 ? "job" : "jobs"}
              </p>
              {task && (
                <button
                  type="button"
                  onClick={() => selectTask(null)}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-sticker-marigold px-3 py-1 text-sm font-semibold text-on-sticker"
                >
                  {taskLabels.get(task)}
                  <span aria-hidden="true">✕</span>
                  <span className="sr-only">(remove this filter)</span>
                </button>
              )}
            </div>

            {area ? (
              <>
                <h2 className="mt-6 font-serif text-2xl font-normal text-text">
                  In {area}{" "}
                  <span className="text-base text-text-2">({inAreaCount})</span>
                </h2>
                {inAreaCount === 0 ? (
                  <p className="mt-2 text-sm text-text-2">
                    No openings listed in {area} right now. Jobs across the city are below.
                  </p>
                ) : (
                  grid(inArea)
                )}
                {cityWide.length > 0 && (
                  <>
                    <h2 className="mt-10 font-serif text-2xl font-normal text-text">
                      Across {areaCity}{" "}
                      <span className="text-base text-text-2">({shown.length - inAreaCount})</span>
                    </h2>
                    <p className="mt-1 text-sm text-text-2">
                      These jobs only say the city, so they may or may not be close to {area}.
                    </p>
                    {grid(cityWide)}
                  </>
                )}
              </>
            ) : (
              grid(shown.slice(0, limit), "mt-5")
            )}

            {shown.length > limit && (
              <div className="mt-8 text-center">
                <button
                  type="button"
                  onClick={() => setLimit(limit + PAGE_SIZE)}
                  className="btn-chunky cursor-pointer rounded-full border border-border-strong bg-surface px-5 py-2.5 text-sm font-semibold text-text hover:bg-sunken"
                >
                  Show more jobs ({shown.length - limit} left)
                </button>
              </div>
            )}
          </>
        )}

        {pool.length > 0 && (
          <div className="mt-12 max-w-3xl space-y-2 border-t border-border pt-6 text-base text-text-2">
            <p>
              <strong className="font-semibold text-text">How we pick these jobs.</strong> We look for
              routine tasks in the words of each ad, so we can get one wrong. It is about the tasks, never
              about the people who do them.
            </p>
            <p>
              <strong className="font-semibold text-text">Stay safe.</strong> Never pay anyone to get a job.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
