"use client";

import Link from "next/link";
import { FEATURES } from "@/lib/features";
import { formatDateTime } from "@/lib/formatDate";
import { useAppState } from "./AppStateProvider";
import { Logo } from "./Logo";

export function Footer({ lastUpdatedAt }: { lastUpdatedAt: string | null }) {
  const {
    t,
    replaySplash,
    buddySettings,
    updateBuddySettings,
    customCursorEnabled,
    setCustomCursorEnabled,
  } = useAppState();
  const formattedUpdated = lastUpdatedAt ? formatDateTime(lastUpdatedAt) : null;

  return (
    <footer className="mt-20 border-t border-border bg-surface">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-10 sm:px-6">
        <div className="flex flex-col gap-8 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2.5">
              <Logo variant="mark" size={30} />
              <span className="font-serif text-xl font-normal tracking-tight">
                <span className="text-text">Sol</span>
                <span className="text-primary">venation</span>
              </span>
            </div>
            <p className="text-sm font-medium text-text">
              {t("footer.liveNote")}
            </p>
            {formattedUpdated && (
              <p className="text-xs text-text-2">
                Problems last updated {formattedUpdated}
              </p>
            )}
          </div>

          <nav
            aria-label="Footer navigation"
            className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-medium text-text-2"
          >
            <Link href="/problems" className="hover:text-text">
              {t("nav.problems")}
            </Link>
            {FEATURES.fixedPageInNav && (
              <Link href="/fixed" className="hover:text-text">
                {t("nav.fixed")}
              </Link>
            )}
            {FEATURES.communityPageInNav && (
              <Link href="/community" className="hover:text-text">
                {t("nav.community")}
              </Link>
            )}
            <Link href="/#how-it-works" className="hover:text-text">
              {t("nav.howItWorks")}
            </Link>
            <Link href="/about" className="hover:text-text">
              {t("nav.about")}
            </Link>
            <Link href="/how-we-make-cards" className="hover:text-text">
              How we make these cards
            </Link>
            <Link href="/suggest" className="hover:text-text">
              {t("nav.suggest")}
            </Link>
            <Link href="/credits" className="hover:text-text">
              Credits
            </Link>
            <button
              type="button"
              onClick={replaySplash}
              className="text-sm font-medium text-primary underline decoration-border-strong underline-offset-4 hover:text-primary-hover cursor-pointer"
            >
              {t("footer.replaySplash")}
            </button>
          </nav>
        </div>

        {/* Buddy quick controls in footer */}
        <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4 text-xs text-text-2">
          <span className="font-bold uppercase tracking-wider text-text">
            Buddy:
          </span>
          <button
            type="button"
            onClick={() =>
              updateBuddySettings({ physics: !buddySettings.physics })
            }
            aria-pressed={buddySettings.physics}
            className="rounded-full border border-border bg-bg px-3 py-1 font-semibold text-text hover:bg-sunken cursor-pointer"
          >
            Physics: {buddySettings.physics ? "On" : "Off"}
          </button>
          <button
            type="button"
            onClick={() => updateBuddySettings({ sound: !buddySettings.sound })}
            aria-pressed={buddySettings.sound}
            className="rounded-full border border-border bg-bg px-3 py-1 font-semibold text-text hover:bg-sunken cursor-pointer"
          >
            Sound: {buddySettings.sound ? "On" : "Off"}
          </button>
          <button
            type="button"
            onClick={() =>
              updateBuddySettings({ hidden: !buddySettings.hidden })
            }
            aria-pressed={buddySettings.hidden}
            className="rounded-full border border-border bg-bg px-3 py-1 font-semibold text-text hover:bg-sunken cursor-pointer"
          >
            {buddySettings.hidden ? "Show Buddy" : "Hide Buddy"}
          </button>
          <span className="ml-2 font-bold uppercase tracking-wider text-text">
            Cursor:
          </span>
          <button
            type="button"
            onClick={() => setCustomCursorEnabled(!customCursorEnabled)}
            aria-pressed={customCursorEnabled}
            className="rounded-full border border-border bg-bg px-3 py-1 font-semibold text-text hover:bg-sunken cursor-pointer"
          >
            Custom cursor: {customCursorEnabled ? "On" : "Off"}
          </button>
        </div>
      </div>
    </footer>
  );
}
