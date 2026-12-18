"use client";

import Link from "next/link";
import { useState } from "react";
import { LOCALES } from "@/lib/i18n";
import type { AccountRole, VerificationStatus } from "@/types";
import { createSampleAccount, useAppState } from "./AppStateProvider";
import { Buddy } from "./Buddy";
import {
  getBuilderLevel,
  GrowingLeaf,
  LEVEL_DESCRIPTIONS,
} from "./GrowingLeaf";
import { ThemeToggle } from "./ThemeToggle";
import {
  VERIFICATION_EXPLANATIONS,
  VerificationBadge,
} from "./VerificationBadge";

const ALL_ACCOUNT_ROLES: AccountRole[] = [
  "Builder",
  "Funder",
  "Local checker",
];

const VERIFICATION_STATES: VerificationStatus[] = [
  "Not verified",
  "Pending",
  "Verified",
];

export function MyAccountClient() {
  const {
    account,
    role,
    setRole,
    locale,
    setLocale,
    saveAccount,
    updateAccount,
    updateVerificationStatus,
    signOutDemo,
    deleteAccount,
    showToast,
    buddySettings,
    updateBuddySettings,
  } = useAppState();

  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!account) {
    return (
      <section className="mx-auto flex max-w-2xl flex-col items-center px-4 py-16 text-center sm:px-6">
        <Buddy mood="wave" size={128} />
        <h1 className="mt-4 font-serif text-3xl font-normal text-text">
          No demo account yet
        </h1>
        <p className="mt-2 max-w-md text-base text-text-2">
          Join Solvenation to create a local demo profile, sign in with a demo
          link/OTP, or load a sample Builder account to explore My account.
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/join"
            className="btn-chunky rounded-full border border-primary-hover bg-primary px-6 py-3 text-sm font-semibold text-on-primary hover:bg-primary-hover"
          >
            Join Solvenation
          </Link>
          <Link
            href="/signin"
            className="rounded-full border border-border bg-surface px-5 py-3 text-sm font-semibold text-text hover:bg-sunken"
          >
            Sign in (demo)
          </Link>
          <button
            type="button"
            onClick={() => {
              const sample = createSampleAccount();
              saveAccount(sample, "Builder");
              showToast("Loaded sample Builder account.");
            }}
            className="rounded-full border border-border bg-bg px-5 py-3 text-sm font-semibold text-primary hover:bg-primary-tint cursor-pointer"
          >
            Load sample account
          </button>
        </div>
      </section>
    );
  }

  const level = getBuilderLevel(account.fixedCount);
  const missingRoles = ALL_ACCOUNT_ROLES.filter(
    (r) => !account.roles.includes(r),
  );

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6 sm:py-12">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex rounded-full border border-border bg-sunken px-3 py-1 text-xs font-semibold text-text-2">
            Private view &middot; Only visible to you (demo)
          </span>
          <h1 className="mt-3 font-serif text-4xl font-normal tracking-tight text-text">
            My account
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/profile/me"
            className="btn-chunky rounded-full border border-primary-hover bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary hover:bg-primary-hover"
          >
            View public profile
          </Link>
          <button
            type="button"
            onClick={signOutDemo}
            className="rounded-full border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-text-2 hover:text-text cursor-pointer"
          >
            Sign out (demo)
          </button>
        </div>
      </div>

      {/* Profile overview + private contact details */}
      <section className="rounded-[16px] border border-border bg-surface p-6 sm:p-8">
        <div className="grid gap-6 md:grid-cols-[1.35fr_0.65fr] md:items-center">
          <div className="space-y-4">
            <div>
              <h2 className="font-serif text-2xl font-normal text-text">
                {account.name}
              </h2>
              <p className="text-sm text-text-2">
                {account.city}, {account.state} &middot; Joined {account.joinedAt}
              </p>
            </div>

            <VerificationBadge
              status={account.verificationStatus}
              showExplanation
            />

            {/* Private contact fields (never on public profile) */}
            <div className="grid gap-3 rounded-xl border border-border bg-bg p-4 sm:grid-cols-2">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-text-2">
                  Email (private)
                </p>
                <p className="mt-1 text-sm font-medium text-text">
                  {account.email ?? "Not added"}
                </p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-text-2">
                  Phone (private)
                </p>
                <p className="mt-1 text-sm font-medium text-text">
                  {account.phone ?? "Not added"}
                </p>
              </div>
              <p className="text-xs text-text-2 sm:col-span-2">
                Your email and phone are hidden on{" "}
                <Link
                  href="/profile/me"
                  className="font-semibold text-primary underline underline-offset-4"
                >
                  your public profile
                </Link>
                .
              </p>
            </div>

            {account.skills.length > 0 && (
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-text-2">
                  Skills
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {account.skills.map((skill) => (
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
          </div>

          {account.roles.includes("Builder") && (
            <div className="flex flex-col items-center rounded-2xl border border-border bg-bg p-5 text-center">
              <GrowingLeaf level={level} size={108} />
              <p className="mt-2 font-serif text-xl text-text">{level}</p>
              <p className="mt-0.5 text-xs text-text-2">
                {LEVEL_DESCRIPTIONS[level]}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Roles & Add another role */}
      <section className="rounded-[16px] border border-border bg-surface p-6">
        <h2 className="font-serif text-2xl font-normal text-text">
          Your roles
        </h2>
        <p className="mt-1 text-sm text-text-2">
          One account can hold several roles. Switching your active role here
          stays in sync with the header Dev role switcher. Nobody can check or
          approve their own work.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          {account.roles.map((r) => {
            const active = role === r;
            return (
              <button
                key={r}
                type="button"
                onClick={() => {
                  setRole(r);
                  showToast(`Active role switched to ${r}.`);
                }}
                aria-pressed={active}
                className={[
                  "rounded-full border px-4 py-2 text-sm font-semibold cursor-pointer",
                  active
                    ? "border-primary bg-primary text-on-primary"
                    : "border-border bg-bg text-text hover:bg-sunken",
                ].join(" ")}
              >
                {r}
                {active ? " (Active)" : ""}
              </button>
            );
          })}
        </div>

        {missingRoles.length > 0 && (
          <div className="mt-5 border-t border-border pt-4">
            <p className="text-xs font-bold uppercase tracking-wider text-text-2">
              Add another role
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {missingRoles.map((r) => (
                <Link
                  key={r}
                  href={`/join?addRole=${encodeURIComponent(r)}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border-strong bg-bg px-4 py-2 text-sm font-semibold text-primary hover:bg-primary-tint"
                >
                  <span>+ Add {r}</span>
                </Link>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Verification badge states explainer + demo preview switcher */}
      <section className="rounded-[16px] border border-border bg-surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif text-2xl font-normal text-text">
            Verification status
          </h2>
          <span className="rounded-full bg-sunken px-2.5 py-0.5 text-xs font-semibold text-text-2">
            Demo preview switcher
          </span>
        </div>
        <p className="mt-1 text-sm text-text-2">
          Click any state below to preview how your verification badge appears
          on your public profile.
        </p>

        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {VERIFICATION_STATES.map((state) => {
            const active = account.verificationStatus === state;
            return (
              <button
                key={state}
                type="button"
                onClick={() => {
                  updateVerificationStatus(state);
                  showToast(`Verification state set to "${state}" (demo).`);
                }}
                aria-pressed={active}
                className={[
                  "flex flex-col items-start gap-2 rounded-xl border p-4 text-left cursor-pointer",
                  active
                    ? "border-primary bg-primary-tint"
                    : "border-border bg-bg hover:bg-sunken",
                ].join(" ")}
              >
                <VerificationBadge status={state} />
                <p className="text-xs leading-relaxed text-text-2">
                  {VERIFICATION_EXPLANATIONS[state]}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Settings: Notifications, Language, Theme */}
      <section className="rounded-[16px] border border-border bg-surface p-6 space-y-6">
        <h2 className="font-serif text-2xl font-normal text-text">Settings</h2>

        {/* Notifications */}
        <div className="space-y-3 border-b border-border pb-6">
          <p className="text-sm font-semibold text-text">Notifications</p>
          {[
            {
              key: "stepUpdates" as const,
              label: "Step approvals and progress updates",
              help: "Know when a step is submitted or approved on problems you follow.",
            },
            {
              key: "cityProblems" as const,
              label: `New problems spotted in ${account.city}`,
              help: "Get a calm ping when a verified local problem is added nearby.",
            },
            {
              key: "weeklySummary" as const,
              label: "Weekly city digest",
              help: "One plain weekly email with Problem of the week and recent fixes.",
            },
          ].map((item) => (
            <label
              key={item.key}
              className="flex items-start justify-between gap-4 rounded-xl border border-border bg-bg p-3.5 cursor-pointer"
            >
              <div>
                <p className="text-sm font-semibold text-text">{item.label}</p>
                <p className="text-xs text-text-2">{item.help}</p>
              </div>
              <input
                type="checkbox"
                checked={account.notifications[item.key]}
                onChange={(e) => {
                  updateAccount({
                    notifications: {
                      ...account.notifications,
                      [item.key]: e.target.checked,
                    },
                  });
                  showToast("Notification preference saved (demo).");
                }}
                className="mt-1 h-4 w-4 accent-primary cursor-pointer"
              />
            </label>
          ))}
        </div>

        {/* Language & Theme */}
        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <p className="text-sm font-semibold text-text">Language</p>
            <p className="mt-0.5 text-xs text-text-2">
              Changes UI copy across Solvenation with English fallback.
            </p>
            <div className="mt-3 inline-flex items-center gap-1 rounded-full border border-border bg-sunken p-1">
              {LOCALES.map((item) => {
                const active = locale === item.code;
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => setLocale(item.code)}
                    aria-pressed={active}
                    className={[
                      "rounded-full px-3 py-1 text-xs font-semibold cursor-pointer",
                      active
                        ? "border border-border bg-surface text-text"
                        : "text-text-2 hover:text-text",
                    ].join(" ")}
                  >
                    {item.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-sm font-semibold text-text">Theme</p>
            <p className="mt-0.5 text-xs text-text-2">
              Follows your device setting by default.
            </p>
            <div className="mt-3">
              <ThemeToggle />
            </div>
          </div>
        </div>

        {/* Buddy settings group */}
        <div className="space-y-3 border-t border-border pt-6">
          <p className="text-sm font-semibold text-text">Buddy</p>
          <p className="text-xs text-text-2">
            Control physics, soft sounds, and visibility for Buddy across the
            site. Saved in this browser.
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="flex items-center justify-between gap-3 rounded-xl border border-border bg-bg p-3.5 cursor-pointer">
              <span className="text-sm font-semibold text-text">Physics</span>
              <input
                type="checkbox"
                checked={buddySettings.physics}
                onChange={(e) => {
                  updateBuddySettings({ physics: e.target.checked });
                  showToast("Buddy physics setting saved.");
                }}
                className="h-4 w-4 accent-primary cursor-pointer"
              />
            </label>
            <label className="flex items-center justify-between gap-3 rounded-xl border border-border bg-bg p-3.5 cursor-pointer">
              <span className="text-sm font-semibold text-text">Sound</span>
              <input
                type="checkbox"
                checked={buddySettings.sound}
                onChange={(e) => {
                  updateBuddySettings({ sound: e.target.checked });
                  showToast("Buddy sound setting saved.");
                }}
                className="h-4 w-4 accent-primary cursor-pointer"
              />
            </label>
            <label className="flex items-center justify-between gap-3 rounded-xl border border-border bg-bg p-3.5 cursor-pointer">
              <span className="text-sm font-semibold text-text">
                Hide Buddy
              </span>
              <input
                type="checkbox"
                checked={buddySettings.hidden}
                onChange={(e) => {
                  updateBuddySettings({ hidden: e.target.checked });
                  showToast("Buddy visibility setting saved.");
                }}
                className="h-4 w-4 accent-primary cursor-pointer"
              />
            </label>
          </div>
        </div>
      </section>

      {/* Delete account (demo) — calm serious zone */}
      <section className="rounded-[16px] border border-border bg-surface p-6">
        <h2 className="font-serif text-xl font-normal text-text">
          Delete account (demo)
        </h2>
        <p className="mt-1 text-sm text-text-2">
          Removes your saved demo profile from this browser and switches the Dev
          role back to Visitor.
        </p>

        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="mt-4 rounded-full border border-money bg-bg px-5 py-2 text-sm font-semibold text-money hover:bg-money-tint cursor-pointer"
          >
            Delete demo account
          </button>
        ) : (
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-money bg-money-tint p-4">
            <p className="text-sm font-medium text-text">
              Are you sure? This clears your local demo profile.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  deleteAccount();
                  setConfirmDelete(false);
                }}
                className="rounded-full bg-money px-4 py-1.5 text-xs font-semibold text-on-primary cursor-pointer"
              >
                Yes, delete demo account
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-full border border-border bg-surface px-4 py-1.5 text-xs font-semibold text-text cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
