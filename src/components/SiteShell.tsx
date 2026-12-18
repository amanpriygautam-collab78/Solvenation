"use client";

import type { ReactNode } from "react";
import { useAppState } from "./AppStateProvider";
import { BuddyHost } from "./buddy/BuddyHost";
import { Footer } from "./Footer";
import { Header } from "./Header";
import { PremiumCursor } from "./PremiumCursor";
import { SplashScreen } from "./SplashScreen";

export function SiteShell({
  children,
  lastUpdatedAt,
}: {
  children: ReactNode;
  lastUpdatedAt: string | null;
}) {
  const { splashReplayKey, toast } = useAppState();

  return (
    <>
      <SplashScreen replayKey={splashReplayKey} />
      <div className="splash-ready-gate flex min-h-dvh flex-col bg-bg text-text">
        <Header />
        <main className="flex-1">{children}</main>
        <Footer lastUpdatedAt={lastUpdatedAt} />
      </div>

      <BuddyHost />
      <PremiumCursor />

      {/* Accessible global toast for feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full border border-border-strong bg-surface px-5 py-2.5 text-sm font-semibold text-text"
        >
          {toast}
        </div>
      )}
    </>
  );
}
