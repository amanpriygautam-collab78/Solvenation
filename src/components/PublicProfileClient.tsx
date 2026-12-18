"use client";

import Link from "next/link";
import { formatInr } from "@/lib/format";
import type {
  Badge,
  Builder,
  Fixed,
  VerificationStatus,
} from "@/types";
import { useAppState } from "./AppStateProvider";
import { Buddy } from "./Buddy";
import {
  getBuilderLevel,
  GrowingLeaf,
  LEVEL_DESCRIPTIONS,
} from "./GrowingLeaf";
import { StatusPill } from "./StatusPill";
import { TopicTag } from "./TopicTag";
import { VerificationBadge } from "./VerificationBadge";

interface PublicProfileClientProps {
  /** When viewing /profile/me, profile is hydrated from the browser demo account */
  isCurrentUser: boolean;
  sampleBuilder: Builder | null;
  allBadges: Badge[];
  completedFixes: Fixed[];
  otherBuilders: Builder[];
}

export function PublicProfileClient({
  isCurrentUser,
  sampleBuilder,
  allBadges,
  completedFixes,
  otherBuilders,
}: PublicProfileClientProps) {
  const { account } = useAppState();

  // Resolve public-only fields (phone and email are NEVER read or rendered here)
  const profile = isCurrentUser
    ? account
      ? {
          name: account.name,
          city: account.city,
          state: account.state,
          roles: account.roles,
          isBuilder: account.roles.includes("Builder"),
          bio:
            account.areaKnowledge ||
            (account.orgName
              ? `${account.orgName} (${account.orgType ?? "Funder"})`
              : `${account.workStyle ?? "Solo"} builder contributing local software fixes.`),
          skills: account.skills,
          languages: account.languages,
          pastWorkLink: account.pastWorkLink,
          verificationStatus: account.verificationStatus,
          fixedCount: account.fixedCount,
          streakWeeks: account.streakWeeks,
          badges: account.badges,
        }
      : null
    : sampleBuilder
      ? {
          name: sampleBuilder.name,
          city: sampleBuilder.city,
          state: sampleBuilder.state,
          roles: ["Builder"] as const,
          isBuilder: true,
          bio: sampleBuilder.bio,
          skills: sampleBuilder.skills,
          languages: ["English", "Marathi"],
          pastWorkLink: undefined,
          verificationStatus: (sampleBuilder.fixedCount >= 1
            ? "Verified"
            : "Pending") as VerificationStatus,
          fixedCount: sampleBuilder.fixedCount,
          streakWeeks: sampleBuilder.streakWeeks,
          badges: sampleBuilder.badges,
        }
      : null;

  if (!profile) {
    return (
      <section className="mx-auto flex max-w-2xl flex-col items-center px-4 py-16 text-center sm:px-6">
        <Buddy mood="sleepy" size={128} />
        <h1 className="mt-4 font-serif text-3xl font-normal text-text">
          No public profile yet
        </h1>
        <p className="mt-2 max-w-md text-base text-text-2">
          Create a quick demo profile or sign in first to preview your public
          Solvenation profile.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href="/join"
            className="btn-chunky rounded-full border border-primary-hover bg-primary px-6 py-2.5 text-sm font-semibold text-on-primary"
          >
            Join Solvenation
          </Link>
          <Link
            href="/profile/builder-03"
            className="rounded-full border border-border bg-surface px-5 py-2.5 text-sm font-semibold text-text hover:bg-sunken"
          >
            See a sample Grove builder
          </Link>
        </div>
      </section>
    );
  }

  const level = getBuilderLevel(profile.fixedCount);

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-12">
      {/* Top bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <span className="rounded-full border border-border bg-sunken px-3 py-1 text-xs font-semibold text-text-2">
          Public profile &middot; Phone &amp; email are never shown
        </span>
        {isCurrentUser && (
          <Link
            href="/account"
            className="text-sm font-semibold text-primary underline decoration-border-strong underline-offset-4 hover:text-primary-hover"
          >
            Edit in My account
          </Link>
        )}
      </div>

      {/* Main profile header card */}
      <section className="rounded-[16px] border border-border bg-surface p-6 sm:p-8">
        <div className="grid gap-6 md:grid-cols-[1.35fr_0.65fr] md:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              {profile.roles.map((r) => (
                <span
                  key={r}
                  className="rounded-full bg-primary-tint px-3 py-0.5 text-xs font-semibold text-primary"
                >
                  {r}
                </span>
              ))}
              <span className="text-sm font-medium text-text-2">
                {profile.city}, {profile.state}
              </span>
            </div>

            <h1 className="mt-3 font-serif text-3xl font-normal tracking-tight text-text sm:text-4xl">
              {profile.name}
            </h1>

            <p className="mt-2.5 max-w-xl text-base leading-relaxed text-text-2">
              {profile.bio}
            </p>

            {/* Verification badge with short explanation */}
            <div className="mt-4">
              <VerificationBadge
                status={profile.verificationStatus}
                showExplanation
              />
            </div>

            {/* Skills */}
            {profile.skills.length > 0 && (
              <div className="mt-5">
                <p className="text-xs font-bold uppercase tracking-wider text-text-2">
                  Skills
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {profile.skills.map((skill) => (
                    <span
                      key={skill}
                      className="rounded-full border border-border bg-bg px-3 py-1 text-xs font-semibold text-text"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {profile.pastWorkLink && (
              <p className="mt-4 text-sm text-text-2">
                Past work:{" "}
                <a
                  href={profile.pastWorkLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-primary underline decoration-border-strong underline-offset-4 hover:text-primary-hover"
                >
                  {profile.pastWorkLink}
                </a>
              </p>
            )}
          </div>

          {/* Builder growing-leaf level card */}
          {profile.isBuilder && (
            <div className="flex flex-col items-center rounded-2xl border border-border bg-bg p-5 text-center">
              <GrowingLeaf level={level} size={116} />
              <p className="mt-2 font-serif text-2xl font-normal text-text">
                {level}
              </p>
              <p className="mt-0.5 text-xs text-text-2">
                {LEVEL_DESCRIPTIONS[level]}
              </p>
              {profile.streakWeeks > 0 && (
                <p className="mt-3 rounded-full bg-sticker-marigold px-3 py-1 text-xs font-bold text-on-sticker">
                  {profile.streakWeeks}{" "}
                  {profile.streakWeeks === 1 ? "week" : "weeks"} of updates in a
                  row
                </p>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Badges shelf (builders) */}
      {profile.isBuilder && (
        <section className="mt-8 rounded-[16px] border border-border bg-surface p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-serif text-2xl font-normal text-text">
              Badges shelf
            </h2>
            <span className="text-xs text-text-2">
              Earned only from verified steps and confirmed fixes
            </span>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {allBadges.map((badge) => {
              const earned = profile.badges.includes(badge.id);
              return (
                <div
                  key={badge.id}
                  className={[
                    "rounded-xl border p-4",
                    earned
                      ? "border-primary bg-primary-tint"
                      : "border-border bg-bg opacity-60",
                  ].join(" ")}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-text">
                      {badge.label}
                    </span>
                    <span
                      className={[
                        "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase",
                        earned
                          ? "bg-primary text-on-primary"
                          : "bg-sunken text-text-2",
                      ].join(" ")}
                    >
                      {earned ? "Earned" : "Locked"}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-text-2">
                    {badge.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Completed problems */}
      <section className="mt-8 rounded-[16px] border border-border bg-surface p-6">
        <h2 className="font-serif text-2xl font-normal text-text">
          Completed problems ({completedFixes.length})
        </h2>

        {completedFixes.length === 0 ? (
          <div className="mt-4 flex flex-col items-center rounded-xl border border-border bg-bg px-6 py-8 text-center">
            <Buddy mood="sleepy" size={96} />
            <p className="mt-2 font-serif text-lg text-text">
              No confirmed fixes on this profile yet.
            </p>
            <p className="mt-1 text-sm text-text-2">
              Once a fix runs 30 days with real users and passes local checks,
              it appears here with before-and-after proof.
            </p>
          </div>
        ) : (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {completedFixes.map((fix) => (
              <article
                key={fix.id}
                className="flex flex-col rounded-xl border border-border bg-bg p-5"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <TopicTag topic={fix.topic} />
                  <StatusPill status="Fixed" />
                  <span className="text-xs font-medium text-text-2">
                    {fix.city}
                  </span>
                </div>
                <h3 className="mt-2.5 font-serif text-xl font-normal text-text">
                  {fix.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-text-2">
                  {fix.afterText}
                </p>
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 mt-4 text-xs text-text-2">
                  <span>
                    Total cost:{" "}
                    <strong className="text-money">
                      {formatInr(fix.costInr)}
                    </strong>
                  </span>
                  <span>
                    Time taken:{" "}
                    <strong className="text-text">
                      {fix.timeTakenDays} days
                    </strong>
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Quick links to preview all 4 growing-leaf levels */}
      <section className="mt-8 border-t border-border pt-6">
        <p className="text-xs font-bold uppercase tracking-wider text-text-2">
          Explore sample builder levels
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {otherBuilders.map((b) => (
            <Link
              key={b.id}
              href={`/profile/${b.id}`}
              className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3.5 py-1.5 text-sm font-medium text-text hover:bg-sunken"
            >
              <span>{b.name}</span>
              <span className="rounded-full bg-primary-tint px-2 py-0.5 text-xs font-semibold text-primary">
                {b.level}
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
