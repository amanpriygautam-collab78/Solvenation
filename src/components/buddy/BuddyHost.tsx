"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useAppState } from "@/components/AppStateProvider";
import { getProblem } from "@/lib/api";
import { isSeriousTopic, type BuddyContext, type Problem } from "@/types";
import { BuddyFace } from "./BuddyFace";
import { BuddyMenu } from "./BuddyMenu";
import { ChatPanel } from "./ChatPanel";

const LazyBuddyPhysics = dynamic(
  () => import("./BuddyPhysics").then((m) => m.BuddyPhysics),
  { ssr: false },
);

const SERIOUS_ROUTE_PREFIXES = [
  "/funder",
  "/admin",
  "/checker",
  "/account",
  "/signin",
  "/legal",
  "/privacy",
];

export function BuddyHost() {
  const pathname = usePathname();
  const { role, account, buddySettings } = useAppState();

  const [chatOpen, setChatOpen] = useState(false);
  const [chatState, setChatState] = useState<
    "closed" | "open" | "thinking" | "talking"
  >("closed");
  const [chatRect, setChatRect] = useState<DOMRect | null>(null);
  const [staticMenuOpen, setStaticMenuOpen] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [activeProblem, setActiveProblem] = useState<Problem | null>(null);

  // Listen to prefers-reduced-motion
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Load problem context on /problems/[id] or /builder/problems/[id]
  useEffect(() => {
    const match = pathname.match(/^\/(?:builder\/)?problems\/([^/]+)$/);
    if (!match) {
      setActiveProblem(null);
      return;
    }
    let cancelled = false;
    getProblem(match[1]).then((prob) => {
      if (!cancelled) setActiveProblem(prob);
    });
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  const isSeriousPage = useMemo(() => {
    if (SERIOUS_ROUTE_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
      return true;
    }
    if (activeProblem && isSeriousTopic(activeProblem.topic)) {
      return true;
    }
    return false;
  }, [pathname, activeProblem]);

  const context: BuddyContext = useMemo(
    () => ({
      pathname,
      role,
      city: account?.city,
      problemId: activeProblem?.id,
      problemTitle: activeProblem?.title,
      problemSummary: activeProblem?.summary,
      problemOneLineIdea: activeProblem?.oneLineIdea,
    }),
    [pathname, role, account?.city, activeProblem],
  );

  // /dev/buddy mounts its own interactive sandbox Buddy
  if (pathname.startsWith("/dev/buddy") || buddySettings.hidden) {
    return null;
  }

  const usePhysics =
    buddySettings.physics && !reducedMotion && !isSeriousPage;

  return (
    <>
      {usePhysics ? (
        <LazyBuddyPhysics
          chatOpen={chatOpen}
          chatState={chatState}
          chatRect={chatRect}
          onToggleChat={() => setChatOpen((prev) => !prev)}
        />
      ) : (
        /* Static / Calm Serious Zone / Reduced-Motion button at bottom-right */
        <div className="no-print fixed right-5 bottom-5 z-40">
          <div className="relative">
            <button
              type="button"
              onClick={() => setChatOpen((prev) => !prev)}
              aria-label={
                chatOpen ? "Close Buddy help chat" : "Open Buddy help chat"
              }
              className={[
                "inline-flex items-center gap-2 rounded-full border border-border-strong bg-surface transition-colors hover:bg-sunken cursor-pointer",
                isSeriousPage ? "px-3.5 py-2" : "p-1.5",
              ].join(" ")}
            >
              <BuddyFace
                expression={
                  isSeriousPage
                    ? "idle"
                    : chatState === "thinking"
                      ? "thinking"
                      : chatState === "talking"
                        ? "talking"
                        : chatOpen
                          ? "happy"
                          : "idle"
                }
                calm={isSeriousPage}
                size={isSeriousPage ? 32 : 58}
              />
              {isSeriousPage && (
                <span className="text-xs font-semibold text-text">
                  Help chat
                </span>
              )}
            </button>

            <button
              type="button"
              aria-label="Buddy options menu"
              aria-expanded={staticMenuOpen}
              aria-haspopup="menu"
              onClick={() => setStaticMenuOpen((prev) => !prev)}
              className="absolute -top-2 -right-2 inline-flex h-6 w-6 items-center justify-center rounded-full border border-border-strong bg-surface text-xs font-bold text-text-2 hover:text-text cursor-pointer"
            >
              &vellip;
            </button>

            {staticMenuOpen && (
              <div className="absolute right-0 bottom-full mb-2 z-50">
                <BuddyMenu
                  open={staticMenuOpen}
                  onClose={() => setStaticMenuOpen(false)}
                  onNudge={() => {}}
                  onReset={() => {}}
                  physicsAllowed={!reducedMotion && !isSeriousPage}
                />
              </div>
            )}
          </div>
        </div>
      )}

      <ChatPanel
        open={chatOpen}
        onClose={() => setChatOpen(false)}
        context={context}
        calm={isSeriousPage}
        onChatStateChange={setChatState}
        onRectChange={setChatRect}
      />
    </>
  );
}
