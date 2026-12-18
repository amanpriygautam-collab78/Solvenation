"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import { getTopicStickerClass } from "@/lib/format";
import { formatDate } from "@/lib/formatDate";
import type { Problem, ProblemStatus, Topic } from "@/types";
import { Buddy } from "./Buddy";
import { FadeUp } from "./FadeUp";
import { StatusPill } from "./StatusPill";
import { TopicTag } from "./TopicTag";

const ALL_TOPICS: Topic[] = [
  "Health",
  "Farming",
  "Education",
  "Small business",
  "City services",
  "Safety and transparency",
];

// Only honest statuses backed by real data
const HONEST_STATUSES: ProblemStatus[] = [
  "Spotted",
  "Many are facing this",
  "Fixed by others",
  "Stale",
];

type SortOption = "newest" | "most-sources";

export function ProblemsBoardClient({
  initialProblems,
}: {
  initialProblems: Problem[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Read filter & sort state directly from URL query params
  const query = searchParams.get("q") ?? "";
  const city = searchParams.get("city") ?? "";
  const topic = (searchParams.get("topic") ?? "") as Topic | "";
  const status = (searchParams.get("status") ?? "") as ProblemStatus | "";
  const sort = (searchParams.get("sort") ?? "newest") as SortOption;

  const cities = useMemo(
    () =>
      Array.from(new Set(initialProblems.map((p) => p.city).filter(Boolean))).sort(
        (a, b) => a.localeCompare(b),
      ),
    [initialProblems],
  );

  const updateParams = useCallback(
    (updates: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(updates)) {
        if (!value || value === "all" || value === "newest") {
          next.delete(key);
        } else {
          next.set(key, value);
        }
      }
      const qs = next.toString();
      router.replace(qs ? `/problems?${qs}` : "/problems", { scroll: false });
    },
    [router, searchParams],
  );

  const clearFilters = useCallback(() => {
    router.replace("/problems", { scroll: false });
  }, [router]);

  const hasActiveFilters = Boolean(query || city || topic || status);

  const filteredProblems = useMemo(() => {
    const q = query.trim().toLowerCase();

    const matches = initialProblems.filter((problem) => {
      if (q) {
        const haystack =
          `${problem.title} ${problem.summary} ${problem.city} ${problem.state} ${problem.oneLineIdea}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      if (city && problem.city.toLowerCase() !== city.toLowerCase()) {
        return false;
      }
      if (topic && problem.topic !== topic) {
        return false;
      }
      if (status && problem.status !== status) {
        return false;
      }
      return true;
    });

    return [...matches].sort((a, b) => {
      if (sort === "most-sources") {
        return b.sources.length - a.sources.length;
      }
      return (b.approvedAt ?? b.createdAt).localeCompare(
        a.approvedAt ?? a.createdAt,
      );
    });
  }, [initialProblems, query, city, topic, status, sort]);

  return (
    <div className="pb-12">
      {/* Page heading */}
      <div className="mx-auto max-w-7xl px-4 pt-10 pb-6 sm:px-6">
        <h1 className="font-serif text-4xl font-normal tracking-tight text-text sm:text-5xl">
          Local problems on the board
        </h1>
        <p className="mt-2 max-w-2xl text-base text-text-2">
          Live from Indian public sources. Every card is checked by a person and
          links directly to its original sources.
        </p>
      </div>

      {/* Sticky filter bar */}
      <div className="sticky top-[61px] z-30 border-y border-border bg-bg">
        <div className="mx-auto max-w-7xl space-y-3 px-4 py-3.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Search */}
            <label className="relative min-w-[210px] flex-1">
              <span className="sr-only">Search problems</span>
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-text-2"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="M21 21l-4.3-4.3" />
              </svg>
              <input
                type="search"
                value={query}
                onChange={(e) => updateParams({ q: e.target.value })}
                placeholder="Search problems, cities, or ideas..."
                className="w-full rounded-full border border-border bg-surface py-2 pr-4 pl-10 text-sm text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
              />
            </label>

            {/* City select */}
            {cities.length > 0 && (
              <label className="inline-flex items-center">
                <span className="sr-only">Filter by city</span>
                <select
                  value={city}
                  onChange={(e) => updateParams({ city: e.target.value })}
                  className="rounded-full border border-border bg-surface px-3.5 py-2 text-sm font-medium text-text cursor-pointer"
                >
                  <option value="">All locations</option>
                  {cities.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {/* Status select */}
            <label className="inline-flex items-center">
              <span className="sr-only">Filter by status</span>
              <select
                value={status}
                onChange={(e) => updateParams({ status: e.target.value })}
                className="rounded-full border border-border bg-surface px-3.5 py-2 text-sm font-medium text-text cursor-pointer"
              >
                <option value="">All statuses</option>
                {HONEST_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>

            {/* Sort */}
            <label className="ml-auto inline-flex items-center gap-1.5">
              <span className="text-xs font-semibold uppercase tracking-wide text-text-2">
                Sort
              </span>
              <select
                value={sort}
                onChange={(e) => updateParams({ sort: e.target.value })}
                className="rounded-full border border-border bg-surface px-3.5 py-2 text-sm font-medium text-text cursor-pointer"
              >
                <option value="newest">Newest</option>
                <option value="most-sources">Most sources</option>
              </select>
            </label>
          </div>

          {/* Topic coloured chips row */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-text-2">
              Topics:
            </span>
            {ALL_TOPICS.map((t) => {
              const active = topic === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => updateParams({ topic: active ? null : t })}
                  aria-pressed={active}
                  className={[
                    "rounded-full px-3 py-1 text-xs font-semibold transition-transform cursor-pointer",
                    getTopicStickerClass(t),
                    active
                      ? "ring-2 ring-text ring-offset-2 ring-offset-bg"
                      : "opacity-85 hover:opacity-100",
                  ].join(" ")}
                >
                  {t}
                </button>
              );
            })}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="ml-auto text-xs font-semibold text-primary underline decoration-border-strong underline-offset-4 hover:text-primary-hover cursor-pointer"
              >
                Clear filters
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Result count + grid */}
      <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
        {initialProblems.length > 0 && (
          <p className="text-sm font-medium text-text-2" aria-live="polite">
            Showing{" "}
            <strong className="font-semibold text-text">
              {filteredProblems.length}
            </strong>{" "}
            of {initialProblems.length}{" "}
            {initialProblems.length === 1 ? "problem" : "problems"}
          </p>
        )}

        {initialProblems.length === 0 ? (
          <div className="mt-10 flex flex-col items-center justify-center rounded-[16px] border border-border bg-surface px-6 py-14 text-center">
            <Buddy mood="sleepy" size={128} />
            <h2 className="mt-4 font-serif text-2xl font-normal text-text">
              No problems yet. Check back soon.
            </h2>
            <p className="mt-2 max-w-md text-base text-text-2">
              We publish problems only after checking real public sources by
              hand. Know a local issue software could help solve?
            </p>
            <Link
              href="/suggest"
              className="btn-chunky mt-6 rounded-full border border-primary-hover bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary hover:bg-primary-hover"
            >
              Suggest a problem
            </Link>
          </div>
        ) : filteredProblems.length === 0 ? (
          <div className="mt-10 flex flex-col items-center justify-center rounded-[16px] border border-border bg-surface px-6 py-14 text-center">
            <Buddy mood="sleepy" size={128} />
            <h2 className="mt-4 font-serif text-2xl font-normal text-text">
              No matching problems found.
            </h2>
            <p className="mt-2 max-w-md text-base text-text-2">
              Try loosening a filter, or suggest a real local problem software
              could solve.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={clearFilters}
                className="btn-chunky rounded-full border border-border-strong bg-bg px-5 py-2.5 text-sm font-semibold text-text hover:bg-sunken cursor-pointer"
              >
                Clear filters
              </button>
              <Link
                href="/suggest"
                className="btn-chunky rounded-full border border-primary-hover bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary hover:bg-primary-hover"
              >
                Suggest a problem
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-5 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filteredProblems.map((problem, idx) => (
              <FadeUp key={problem.id} delayMs={Math.min(idx * 50, 250)}>
                <Link
                  href={`/problems/${problem.id}`}
                  data-cursor="card"
                  className="group block h-full rounded-[16px] focus-visible:outline-2"
                >
                  <article className="flex h-full flex-col overflow-hidden rounded-[16px] border border-border bg-surface transition-transform duration-200 ease-out group-hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-y-0">
                    {/* Sticker-style top bar */}
                    <div className="flex items-center justify-between gap-2 border-b border-border bg-sunken px-5 py-3">
                      <TopicTag topic={problem.topic} />
                      <span className="text-xs font-semibold text-text-2">
                        {!problem.city || problem.city.toLowerCase() === "india"
                          ? "Not specified in sources"
                          : problem.city === problem.state || !problem.state
                            ? problem.city
                            : `${problem.city}, ${problem.state}`}
                      </span>
                    </div>

                    <div className="flex flex-1 flex-col p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <StatusPill status={problem.status} />
                        <span className="text-xs font-medium text-text-2">
                          {problem.sources.length}{" "}
                          {problem.sources.length === 1 ? "source" : "sources"}
                        </span>
                      </div>

                      <h2 className="mt-3 font-serif text-xl font-normal leading-snug text-text group-hover:text-primary">
                        {problem.title}
                      </h2>

                      <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-text-2">
                        {problem.summary}
                      </p>

                      <div className="mt-4 rounded-xl border border-border bg-bg px-3.5 py-2.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-text-2">
                          What could be built
                        </p>
                        <p className="mt-0.5 text-sm font-medium text-text">
                          {problem.oneLineIdea}
                        </p>
                      </div>

                      <div className="mt-auto pt-4 space-y-2">
                        <div className="flex items-center justify-between gap-2 border-t border-border pt-3.5 text-xs text-text-2">
                          <span className="truncate">
                            Who pays:{" "}
                            <strong className="font-semibold text-text">
                              Funder wanted
                            </strong>
                          </span>
                          <span className="shrink-0">
                            Last checked{" "}
                            {formatDate(problem.checkedAt ?? problem.createdAt)}
                          </span>
                        </div>
                        <p className="text-[11px] text-text-2">
                          {problem.reviewStatus === "auto"
                            ? `Auto-published on ${formatDate(problem.publishedAt ?? problem.createdAt)} from public sources. Not yet checked by a person.`
                            : `Checked by a person on ${formatDate(problem.approvedAt ?? problem.publishedAt ?? problem.createdAt)}`}
                        </p>
                      </div>
                    </div>
                  </article>
                </Link>
              </FadeUp>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
