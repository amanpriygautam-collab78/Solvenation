"use client";

import Link from "next/link";
import { getTopicStickerClass } from "@/lib/format";
import { formatDate } from "@/lib/formatDate";
import { isSeriousTopic, type Problem, type SiteStats } from "@/types";
import { useAppState } from "./AppStateProvider";
import { Buddy } from "./Buddy";
import { CountUp } from "./CountUp";
import { FadeUp } from "./FadeUp";
import {
  ApprovedStepIllustration,
  NoticeBoardIllustration,
  PhoneChatIllustration,
  WavyUnderline,
} from "./Illustrations";
import { StatusPill } from "./StatusPill";

interface HomePageContentProps {
  latestProblems: Problem[];
  stats: SiteStats;
}

export function HomePageContent({
  latestProblems,
  stats,
}: HomePageContentProps) {
  const { t } = useAppState();

  return (
    <div className="overflow-x-clip">
      {/* =====================================================================
          HERO
         ===================================================================== */}
      <section className="relative mx-auto max-w-7xl px-4 pt-12 pb-16 sm:px-6 sm:pt-16 sm:pb-20">
        {/* Flat pastel blobs behind hero */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1200 480"
          fill="none"
          className="pointer-events-none absolute inset-0 -z-10 h-full w-full"
          preserveAspectRatio="xMidYMid slice"
        >
          <path
            d="M42 128 C34 46, 152 10, 248 42 C328 68, 344 166, 286 226 C228 286, 98 288, 56 222 C44 202, 44 166, 42 128Z"
            fill="var(--color-primary-tint)"
          />
          <path
            d="M880 74 C926 16, 1068 20, 1134 94 C1194 162, 1168 278, 1082 318 C992 360, 868 312, 846 222 C834 170, 846 116, 880 74Z"
            fill="var(--color-sticker-peach)"
            opacity="0.32"
          />
          <path
            d="M668 332 C706 286, 804 290, 842 342 C876 388, 846 446, 774 456 C704 466, 636 422, 646 372 C650 356, 656 346, 668 332Z"
            fill="var(--color-sticker-sky)"
            opacity="0.28"
          />
        </svg>

        <div className="grid items-center gap-10 lg:grid-cols-[1.25fr_0.75fr]">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-primary">
              {t("hero.tagline")}
            </p>

            <h1 className="mt-5 font-serif text-4xl font-normal leading-[1.1] tracking-tight text-text sm:text-5xl lg:text-[58px]">
              {t("hero.headlineStart")}
              <span className="relative inline-block">
                <span className="relative z-10">{t("hero.headlineAccent")}</span>
                <WavyUnderline className="absolute -bottom-2 left-0 h-3.5 w-full" />
              </span>
              {t("hero.headlineEnd")}
            </h1>

            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-text-2">
              {t("hero.subtitle")}
            </p>

            {/* Two honest CTA buttons */}
            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link
                href="/problems"
                data-magnetic="true"
                className="btn-chunky inline-flex items-center justify-center rounded-full border border-primary-hover bg-primary px-6 py-3.5 text-base font-semibold text-on-primary hover:bg-primary-hover"
              >
                {t("hero.ctaBrowse")}
              </Link>
              <Link
                href="/suggest"
                className="btn-chunky inline-flex items-center justify-center rounded-full border border-border-strong bg-surface px-6 py-3.5 text-base font-semibold text-text hover:bg-sunken"
              >
                {t("hero.ctaSuggest")}
              </Link>
            </div>

            {/* Real count of live problems */}
            <div className="mt-8 inline-flex items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3">
              <span className="inline-flex h-10 min-w-10 items-center justify-center rounded-full bg-sticker-lime px-3 font-serif text-2xl font-semibold text-on-sticker">
                <CountUp value={stats.liveProblemsCount} durationMs={600} />
              </span>
              <span className="text-base font-medium text-text-2">
                {t("hero.liveCountLabel")}
              </span>
            </div>
          </div>

          {/* Buddy waving card */}
          <div className="flex flex-col items-center lg:items-end">
            <div className="relative flex flex-col items-center rounded-[16px] border border-border bg-surface px-8 py-7 text-center sm:rotate-1">
              <span className="rounded-full bg-sticker-marigold px-3 py-0.5 text-xs font-semibold text-on-sticker">
                Hi, neighbour!
              </span>
              <Buddy mood="wave" size={144} className="my-2" />
              <p className="max-w-[240px] text-sm leading-relaxed text-text-2">
                Every problem on this board comes from real public sources and
                is reviewed by a person before publishing.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          LATEST FROM PUBLIC SOURCES (3 most recent approved problems)
         ===================================================================== */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <h2 className="font-serif text-3xl font-normal tracking-tight text-text sm:text-4xl">
              {t("section.featuredTitle")}
            </h2>
            <p className="mt-1.5 text-base text-text-2">
              {t("section.featuredSubtitle")}
            </p>
          </div>
          {stats.liveProblemsCount > 0 && (
            <Link
              href="/problems"
              className="text-base font-semibold text-primary underline decoration-border-strong underline-offset-4 hover:text-primary-hover"
            >
              Browse all {stats.liveProblemsCount}{" "}
              {stats.liveProblemsCount === 1 ? "problem" : "problems"}
            </Link>
          )}
        </div>

        {latestProblems.length === 0 ? (
          <div className="mt-8 flex flex-col items-center justify-center rounded-[16px] border border-border bg-surface px-6 py-14 text-center">
            <Buddy mood="sleepy" size={112} />
            <h3 className="mt-4 font-serif text-2xl font-normal text-text">
              No problems yet. Check back soon.
            </h3>
            <p className="mt-2 max-w-md text-base text-text-2">
              We publish problems only after checking real public sources by
              hand. Have a local issue software can help fix?
            </p>
            <Link
              href="/suggest"
              className="btn-chunky mt-5 rounded-full border border-primary-hover bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary hover:bg-primary-hover"
            >
              Suggest a problem
            </Link>
          </div>
        ) : (
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {latestProblems.map((problem, index) => {
              const serious = isSeriousTopic(problem.topic);
              const tiltClass = serious
                ? ""
                : index === 0
                  ? "md:-rotate-1"
                  : index === 1
                    ? "md:rotate-1"
                    : "md:-rotate-[0.75deg]";

              return (
                <FadeUp key={problem.id} delayMs={index * 90}>
                  <article
                    data-cursor="card"
                    className={[
                      "flex h-full flex-col overflow-hidden rounded-[16px] border border-border bg-surface transition-transform duration-200 ease-out hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0",
                      tiltClass,
                    ].join(" ")}
                  >
                    {/* Topic colour sticker band */}
                    <div
                      className={[
                        "flex items-center justify-between gap-2 px-5 py-3",
                        getTopicStickerClass(problem.topic),
                      ].join(" ")}
                    >
                      <span className="text-xs font-bold uppercase tracking-wider">
                        {problem.topic}
                      </span>
                      <span className="text-xs font-semibold">
                        {problem.city === problem.state
                          ? problem.city
                          : `${problem.city}, ${problem.state}`}
                      </span>
                    </div>

                    {/* Readable card body */}
                    <div className="flex flex-1 flex-col p-5">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusPill status={problem.status} />
                        <span className="text-xs font-medium text-text-2">
                          {problem.sources.length}{" "}
                          {problem.sources.length === 1 ? "source" : "sources"}
                        </span>
                      </div>

                      <h3 className="mt-3 font-serif text-xl font-normal leading-snug text-text">
                        <Link
                          href={`/problems/${problem.id}`}
                          className="hover:text-primary"
                        >
                          {problem.title}
                        </Link>
                      </h3>

                      <p className="mt-2.5 line-clamp-3 text-base leading-relaxed text-text-2">
                        {problem.summary}
                      </p>

                      <div className="mt-4 rounded-xl border border-border bg-bg px-3.5 py-2.5">
                        <p className="text-xs font-semibold uppercase tracking-wide text-text-2">
                          What could be built
                        </p>
                        <p className="mt-0.5 text-sm font-medium text-text">
                          {problem.oneLineIdea}
                        </p>
                      </div>

                      <div className="mt-auto pt-4 space-y-2">
                        <div className="flex items-center justify-between gap-2 border-t border-border pt-3.5 text-xs text-text-2">
                          <span>
                            Who pays:{" "}
                            <strong className="font-semibold text-text">
                              Funder wanted
                            </strong>
                          </span>
                          <span>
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
                </FadeUp>
              );
            })}
          </div>
        )}
      </section>

      {/* =====================================================================
          HOW IT WORKS (honest 3 steps)
         ===================================================================== */}
      <section
        id="how-it-works"
        className="mx-auto max-w-7xl scroll-mt-24 px-4 py-14 sm:px-6"
      >
        <div className="max-w-2xl">
          <h2 className="font-serif text-3xl font-normal tracking-tight text-text sm:text-4xl">
            {t("section.howTitle")}
          </h2>
          <p className="mt-2 text-base text-text-2">
            We start by gathering real, verifiable local problems from public
            sources. Funding and builder applications will open once the board
            is ready.
          </p>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {[
            {
              step: "1",
              title: "Spot a real problem.",
              body: "We collect software-fixable issues from public Indian news, tenders, civic records, and challenges. Every card links to its original sources and is checked by a person.",
              badgeClass: "bg-sticker-marigold text-on-sticker",
              Illustration: NoticeBoardIllustration,
            },
            {
              step: "2",
              title: "Builders take it up (coming soon).",
              body: "When builder applications open, local teams will apply against a clear 3-item checklist of what counts as fixed.",
              badgeClass: "bg-sticker-lavender text-on-sticker",
              Illustration: PhoneChatIllustration,
            },
            {
              step: "3",
              title: "Pay only for proven work (coming soon).",
              body: "When funding opens, money will be held safely and released step by step only after real users and local checkers confirm the software works.",
              badgeClass: "bg-sticker-lime text-on-sticker",
              Illustration: ApprovedStepIllustration,
            },
          ].map((item, idx) => (
            <FadeUp key={item.step} delayMs={idx * 90}>
              <div className="flex h-full flex-col rounded-[16px] border border-border bg-surface p-6 transition-transform duration-200 ease-out hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0">
                <div className="flex items-center justify-between">
                  <span
                    className={[
                      "inline-flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold",
                      item.badgeClass,
                    ].join(" ")}
                  >
                    {item.step}
                  </span>
                </div>
                <div className="my-4 flex justify-center">
                  <item.Illustration className="h-28 w-40" />
                </div>
                <h3 className="font-serif text-2xl font-normal text-text">
                  {item.title}
                </h3>
                <p className="mt-2 text-base leading-relaxed text-text-2">
                  {item.body}
                </p>
              </div>
            </FadeUp>
          ))}
        </div>
      </section>

      {/* =====================================================================
          WHY YOU CAN TRUST IT
         ===================================================================== */}
      <section className="mx-auto max-w-7xl px-4 pt-10 pb-6 sm:px-6">
        <h2 className="font-serif text-3xl font-normal tracking-tight text-text sm:text-4xl">
          {t("section.trustTitle")}
        </h2>

        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              title: "Original sources on every card",
              body: "Every problem links directly to the original public article, tender, or record so anyone can verify it.",
              icon: (
                <path d="M4 5h16M4 10h16M4 15h10M16 18l2 2 4-4" />
              ),
            },
            {
              title: "Checked by a person",
              body: "AI helps draft plain-English summaries, but every card is reviewed and approved by a person before going live.",
              icon: (
                <>
                  <circle cx="9" cy="7" r="3" />
                  <path d="M3 19c0-3 2.5-5 6-5s6 2 6 5" />
                  <path d="M16 11l2 2 4-4" />
                </>
              ),
            },
            {
              title: "Kept up to date",
              body: "We re-check published problems regularly so anything already solved elsewhere is clearly marked.",
              icon: (
                <>
                  <circle cx="12" cy="12" r="8" />
                  <path d="M12 8v4l2.5 1.5" />
                </>
              ),
            },
            {
              title: "Zero fake numbers",
              body: "No invented counts, no placeholder funding, and no unverified claims. If a feature is not live yet, we say so.",
              icon: (
                <>
                  <circle cx="12" cy="12" r="8" />
                  <path d="M8.5 12.5l2.3 2.3 4.7-5" />
                </>
              ),
            },
          ].map((pillar, idx) => (
            <FadeUp key={pillar.title} delayMs={idx * 70}>
              <div className="flex h-full flex-col rounded-[16px] border border-border bg-surface p-5">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-primary-tint text-primary">
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    {pillar.icon}
                  </svg>
                </span>
                <h3 className="mt-4 font-serif text-xl font-normal text-text">
                  {pillar.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-text-2">
                  {pillar.body}
                </p>
              </div>
            </FadeUp>
          ))}
        </div>
      </section>
    </div>
  );
}
