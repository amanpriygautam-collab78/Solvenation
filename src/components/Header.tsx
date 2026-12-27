"use client";

import Link from "next/link";
import { useState } from "react";
import { FEATURES } from "@/lib/features";
import { LOCALES } from "@/lib/i18n";
import type { UserRole } from "@/types";
import { useAppState } from "./AppStateProvider";
import { BackgroundMusicControl } from "./BackgroundMusicControl";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";

const ROLES: UserRole[] = [
  "Visitor",
  "Builder",
  "Funder",
  "Local checker",
];

export function Header() {
  const { role, setRole, locale, setLocale, t, account } = useAppState();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: { href: string; label: string }[] = [
    { href: "/problems", label: t("nav.problems") },
    ...(FEATURES.jobsPageInNav ? [{ href: "/jobs", label: t("nav.jobs") }] : []),
    ...(FEATURES.fixedPageInNav
      ? [{ href: "/fixed", label: t("nav.fixed") }]
      : []),
    ...(FEATURES.communityPageInNav
      ? [{ href: "/community", label: t("nav.community") }]
      : []),
    { href: "/#how-it-works", label: t("nav.howItWorks") },
    { href: "/about", label: t("nav.about") },
  ];

  if (FEATURES.builderPageInNav && role === "Builder") {
    navItems.push({ href: "/builder", label: t("nav.myWork") });
  } else if (FEATURES.funderPageInNav && role === "Funder") {
    navItems.push({ href: "/funder", label: t("nav.myFunding") });
  } else if (FEATURES.checkerPageInNav && role === "Local checker") {
    navItems.push({ href: "/checker", label: t("nav.checkQueue") });
  }

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-bg">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand horizontal lockup */}
        <Link
          href="/"
          className="inline-flex shrink-0 items-center gap-2 rounded-full pr-1"
          aria-label="Solvenation home"
        >
          <Logo variant="mark" size={36} />
          <span className="font-serif text-2xl font-normal leading-none tracking-tight">
            <span className="text-text">Sol</span>
            <span className="text-primary">venation</span>
          </span>
        </Link>

        {/* Desktop navigation */}
        <nav
          aria-label="Main navigation"
          className="hidden items-center gap-1 lg:flex"
        >
          {navItems.map((item) => (
            <Link
              key={item.href + item.label}
              href={item.href}
              className="rounded-full px-3 py-1.5 text-[15px] font-medium text-text-2 transition-colors hover:bg-sunken hover:text-text"
            >
              {item.label}
            </Link>
          ))}
          <Link
            href="/suggest"
            className="ml-1 rounded-full border border-border bg-surface px-3 py-1.5 text-[15px] font-medium text-primary transition-colors hover:border-border-strong hover:bg-primary-tint"
          >
            {t("nav.suggest")}
          </Link>
        </nav>

        {/* Desktop right controls */}
        <div className="hidden items-center gap-2 lg:flex">
          {/* Language switcher */}
          <div
            role="group"
            aria-label="Language"
            className="inline-flex items-center rounded-full border border-border bg-sunken p-0.5"
          >
            {LOCALES.map((item) => {
              const active = locale === item.code;
              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => setLocale(item.code)}
                  aria-pressed={active}
                  title={item.name}
                  className={[
                    "rounded-full px-2 py-1 text-xs font-semibold transition-colors cursor-pointer",
                    active
                      ? "border border-border bg-surface text-text"
                      : "border border-transparent text-text-2 hover:text-text",
                  ].join(" ")}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <BackgroundMusicControl />
          <ThemeToggle compact />

          {FEATURES.devRoleSwitcher && (
            <label className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-1 text-xs font-medium text-text-2">
              <span className="rounded-full bg-sticker-marigold px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-on-sticker">
                Dev
              </span>
              <span className="sr-only">Switch role</span>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="bg-transparent pr-1 text-xs font-semibold text-text focus:outline-none cursor-pointer"
              >
                {ROLES.map((r) => (
                  <option key={r} value={r} className="bg-surface text-text">
                    {r}
                  </option>
                ))}
              </select>
            </label>
          )}

          {FEATURES.accountsLive && (
            role === "Visitor" ? (
              <div className="flex items-center gap-1.5 pl-1">
                <Link
                  href="/signin"
                  className="rounded-full px-3 py-1.5 text-sm font-medium text-text-2 transition-colors hover:bg-sunken hover:text-text"
                >
                  {t("nav.signIn")}
                </Link>
                <Link
                  href="/join"
                  className="btn-chunky rounded-full border border-primary-hover bg-primary px-4 py-1.5 text-sm font-semibold text-on-primary hover:bg-primary-hover"
                >
                  {t("nav.join")}
                </Link>
              </div>
            ) : (
              <Link
                href="/account"
                className="rounded-full border border-border bg-surface px-3 py-1.5 text-sm font-medium text-text hover:bg-sunken"
              >
                {account ? account.name.split(" ")[0] : "My account"}
              </Link>
            )
          )}
        </div>

        {/* Mobile / tablet quick controls + menu button */}
        <div className="flex items-center gap-2 lg:hidden">
          <BackgroundMusicControl />
          <ThemeToggle compact />
          <button
            type="button"
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface text-text hover:border-border-strong cursor-pointer"
          >
            {mobileOpen ? (
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            ) : (
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Friendly slide-down mobile menu */}
      <div
        id="mobile-nav-drawer"
        className={[
          "overflow-hidden border-t border-border bg-surface transition-[max-height,opacity] duration-200 ease-out lg:hidden",
          mobileOpen ? "max-h-[540px] opacity-100" : "max-h-0 opacity-0 border-t-0",
        ].join(" ")}
      >
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-5 sm:px-6">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            {navItems.map((item) => (
              <Link
                key={item.href + item.label}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-xl px-3 py-2.5 text-base font-medium text-text hover:bg-sunken"
              >
                {item.label}
              </Link>
            ))}
            <Link
              href="/suggest"
              onClick={() => setMobileOpen(false)}
              className="mt-1 rounded-xl border border-border bg-primary-tint px-3 py-2.5 text-base font-semibold text-primary"
            >
              {t("nav.suggest")}
            </Link>
          </nav>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <div
              role="group"
              aria-label="Language"
              className="inline-flex items-center rounded-full border border-border bg-sunken p-0.5"
            >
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
                        : "border border-transparent text-text-2",
                    ].join(" ")}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
