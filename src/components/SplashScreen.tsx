"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SPLASH_SESSION_KEY } from "@/lib/initScripts";
import { LOGO_GEOMETRY } from "./Logo";

interface SplashScreenProps {
  /** Incrementing key to force a fresh replay from the footer link */
  replayKey: number;
  /** Called when the splash finishes or is skipped */
  onComplete?: () => void;
}

type SplashPhase = "hidden" | "playing" | "exiting";

const MIN_DISPLAY_MS = 2400;
const FULL_EXIT_START_MS = 3200;
const FULL_EXIT_DURATION_MS = 260;

const REDUCED_HOLD_END_MS = 1000; // 300ms fade-in + 700ms hold
const REDUCED_EXIT_DURATION_MS = 300;
const SKIP_BUTTON_DELAY_MS = 600;

export function SplashScreen({ replayKey, onComplete }: SplashScreenProps) {
  const [phase, setPhase] = useState<SplashPhase>("hidden");
  const [reducedMotion, setReducedMotion] = useState(false);
  const [showSkip, setShowSkip] = useState(false);
  const skipButtonRef = useRef<HTMLButtonElement | null>(null);
  const phaseRef = useRef<SplashPhase>("hidden");
  const exitTimerRef = useRef<number | null>(null);
  const skipTimerRef = useRef<number | null>(null);
  const completeTimerRef = useRef<number | null>(null);

  const setPhaseSynced = useCallback((next: SplashPhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const clearAllTimers = useCallback(() => {
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    if (skipTimerRef.current !== null) {
      window.clearTimeout(skipTimerRef.current);
      skipTimerRef.current = null;
    }
    if (completeTimerRef.current !== null) {
      window.clearTimeout(completeTimerRef.current);
      completeTimerRef.current = null;
    }
  }, []);

  const finishImmediately = useCallback(() => {
    clearAllTimers();
    try {
      window.sessionStorage.setItem(SPLASH_SESSION_KEY, "1");
    } catch {
      // Ignore storage errors
    }
    document.documentElement.dataset.splash = "done";
    setPhaseSynced("hidden");
    setShowSkip(false);
    onComplete?.();
  }, [clearAllTimers, onComplete, setPhaseSynced]);

  const startExit = useCallback(
    (isReduced: boolean) => {
      if (phaseRef.current !== "playing") return;
      setPhaseSynced("exiting");
      try {
        window.sessionStorage.setItem(SPLASH_SESSION_KEY, "1");
      } catch {
        // Ignore storage errors
      }
      const exitDuration = isReduced
        ? REDUCED_EXIT_DURATION_MS
        : FULL_EXIT_DURATION_MS;
      completeTimerRef.current = window.setTimeout(() => {
        document.documentElement.dataset.splash = "done";
        setPhaseSynced("hidden");
        setShowSkip(false);
        onComplete?.();
      }, exitDuration);
    },
    [onComplete, setPhaseSynced],
  );

  // Determine whether to run the splash on initial mount or replay
  useEffect(() => {
    const isReplay = replayKey > 0;
    const params = new URLSearchParams(window.location.search);
    const forcedByUrl = params.get("splash") === "1";

    let alreadySeen = false;
    try {
      alreadySeen = window.sessionStorage.getItem(SPLASH_SESSION_KEY) === "1";
    } catch {
      alreadySeen = false;
    }

    if (!isReplay && !forcedByUrl && alreadySeen) {
      document.documentElement.dataset.splash = "done";
      setPhaseSynced("hidden");
      return;
    }

    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    setReducedMotion(prefersReduced);
    setShowSkip(false);
    setPhaseSynced("playing");
    // Now that the opaque splash overlay is mounted, reveal the page underneath so exit fades cleanly into it.
    document.documentElement.dataset.splash = "done";

    // Reveal the Skip button after 600ms
    skipTimerRef.current = window.setTimeout(() => {
      setShowSkip(true);
    }, SKIP_BUTTON_DELAY_MS);

    const startTime = performance.now();
    const fontsReadyPromise: Promise<unknown> =
      typeof document.fonts?.ready !== "undefined"
        ? document.fonts.ready.catch(() => undefined)
        : Promise.resolve();

    let cancelled = false;

    const targetStartExitMs = prefersReduced
      ? REDUCED_HOLD_END_MS
      : Math.max(MIN_DISPLAY_MS, FULL_EXIT_START_MS);

    fontsReadyPromise.then(() => {
      if (cancelled || phaseRef.current !== "playing") return;
      const elapsed = performance.now() - startTime;
      const remaining = Math.max(0, targetStartExitMs - elapsed);

      exitTimerRef.current = window.setTimeout(() => {
        if (!cancelled) {
          startExit(prefersReduced);
        }
      }, remaining);
    });

    return () => {
      cancelled = true;
      clearAllTimers();
    };
  }, [replayKey, clearAllTimers, setPhaseSynced, startExit]);

  // Focus the Skip button first when the splash becomes active
  useEffect(() => {
    if (phase === "playing") {
      skipButtonRef.current?.focus();
    }
  }, [phase]);

  // Keyboard skip (Escape or Enter)
  useEffect(() => {
    if (phase !== "playing") return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" || event.key === "Enter") {
        event.preventDefault();
        finishImmediately();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [phase, finishImmediately]);

  if (phase === "hidden") {
    return null;
  }

  const overlayExitClass =
    phase === "exiting"
      ? reducedMotion
        ? "splash-reduced-exit"
        : "splash-overlay-exit"
      : "";

  const contentReducedClass =
    reducedMotion && phase === "playing" ? "splash-reduced-enter" : "";

  return (
    <div
      key={replayKey}
      role="status"
      aria-label="Loading Solvenation"
      aria-live="polite"
      onClick={finishImmediately}
      className={[
        "fixed inset-0 z-50 flex flex-col items-center justify-center bg-bg px-6 select-none cursor-pointer",
        overlayExitClass,
      ].join(" ")}
    >
      {/* Skip button: always in DOM for immediate focus, visually revealed after 600ms */}
      <button
        ref={skipButtonRef}
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          finishImmediately();
        }}
        className={[
          "fixed top-5 right-5 sm:top-7 sm:right-7 rounded-full border border-border bg-surface px-4 py-1.5 text-sm font-medium text-text-2 hover:text-text hover:border-border-strong cursor-pointer transition-opacity duration-200",
          showSkip ? "opacity-100" : "opacity-0",
        ].join(" ")}
      >
        Skip
      </button>

      {/* Centred animated lockup */}
      <div
        className={[
          "flex flex-col items-center pointer-events-none",
          contentReducedClass,
        ].join(" ")}
      >
        <svg
          width={168}
          height={168}
          viewBox={LOGO_GEOMETRY.viewBox}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className="overflow-visible"
        >
          {/* 1. Ring draws clockwise 0-700ms */}
          <path
            d={LOGO_GEOMETRY.ring}
            pathLength={1}
            stroke="var(--color-text)"
            strokeWidth={1.5}
            strokeLinecap="round"
            fill="none"
            className={reducedMotion ? undefined : "splash-ring"}
          />

          {/* 5. Sun drops into the ring's gap 1700-2100ms */}
          <circle
            cx={LOGO_GEOMETRY.sun.cx}
            cy={LOGO_GEOMETRY.sun.cy}
            r={LOGO_GEOMETRY.sun.r}
            fill="var(--color-sun)"
            className={reducedMotion ? undefined : "splash-sun"}
          />

          {/* Leaf group rotated 14deg around (340, 110) */}
          <g transform={LOGO_GEOMETRY.leafTransform}>
            {/* 4. Whole leaf tiny bounce 1500-1700ms */}
            <g className={reducedMotion ? undefined : "splash-leaf-bounce"}>
              {/* 2. Leaf outline draws 300-1000ms */}
              <path
                d={LOGO_GEOMETRY.leafOutline}
                pathLength={1}
                stroke="var(--color-primary)"
                strokeWidth={2.6}
                fill="none"
                strokeLinejoin="round"
                className={reducedMotion ? undefined : "splash-leaf-outline"}
              />

              {/* 2. Stem draws bottom to top 300-1000ms */}
              <path
                d={LOGO_GEOMETRY.stem}
                pathLength={1}
                stroke="var(--color-primary)"
                strokeWidth={2.6}
                strokeLinecap="round"
                fill="none"
                className={reducedMotion ? undefined : "splash-stem"}
              />

              {/* 3. Veins draw outward in pairs bottom to top, 120ms apart (900-1700ms) */}
              {LOGO_GEOMETRY.veinPairs.map((pair) => {
                const veinDelay = 900 + pair.index * 120;
                const nodeDelay = veinDelay + 180;

                return (
                  <g key={pair.index}>
                    <path
                      d={pair.right}
                      pathLength={1}
                      stroke="var(--color-primary)"
                      strokeWidth={1.7}
                      fill="none"
                      strokeLinecap="round"
                      className={reducedMotion ? undefined : "splash-vein"}
                      style={
                        reducedMotion
                          ? undefined
                          : { animationDelay: `${veinDelay}ms` }
                      }
                    />
                    <path
                      d={pair.left}
                      pathLength={1}
                      stroke="var(--color-primary)"
                      strokeWidth={1.7}
                      fill="none"
                      strokeLinecap="round"
                      className={reducedMotion ? undefined : "splash-vein"}
                      style={
                        reducedMotion
                          ? undefined
                          : { animationDelay: `${veinDelay}ms` }
                      }
                    />

                    {/* Right node */}
                    {pair.rightNode.filled ? (
                      <circle
                        cx={pair.rightNode.cx}
                        cy={pair.rightNode.cy}
                        r={3.4}
                        fill="var(--color-primary)"
                        className={reducedMotion ? undefined : "splash-node"}
                        style={
                          reducedMotion
                            ? undefined
                            : { animationDelay: `${nodeDelay}ms` }
                        }
                      />
                    ) : (
                      <circle
                        cx={pair.rightNode.cx}
                        cy={pair.rightNode.cy}
                        r={3.2}
                        stroke="var(--color-primary)"
                        strokeWidth={1.6}
                        fill="none"
                        className={reducedMotion ? undefined : "splash-node"}
                        style={
                          reducedMotion
                            ? undefined
                            : { animationDelay: `${nodeDelay}ms` }
                        }
                      />
                    )}

                    {/* Left node */}
                    {pair.leftNode.filled ? (
                      <circle
                        cx={pair.leftNode.cx}
                        cy={pair.leftNode.cy}
                        r={3.4}
                        fill="var(--color-primary)"
                        className={reducedMotion ? undefined : "splash-node"}
                        style={
                          reducedMotion
                            ? undefined
                            : { animationDelay: `${nodeDelay}ms` }
                        }
                      />
                    ) : (
                      <circle
                        cx={pair.leftNode.cx}
                        cy={pair.leftNode.cy}
                        r={3.2}
                        stroke="var(--color-primary)"
                        strokeWidth={1.6}
                        fill="none"
                        className={reducedMotion ? undefined : "splash-node"}
                        style={
                          reducedMotion
                            ? undefined
                            : { animationDelay: `${nodeDelay}ms` }
                        }
                      />
                    )}
                  </g>
                );
              })}
            </g>
          </g>
        </svg>

        {/* 6. Wordmark: "Sol" then "venation" fade up 12px, 120ms apart (1900-2500ms) */}
        <div className="mt-5 font-serif text-5xl sm:text-6xl font-normal leading-none tracking-tight">
          <span
            className={[
              "inline-block text-text",
              reducedMotion ? "" : "splash-word-sol",
            ].join(" ")}
          >
            Sol
          </span>
          <span
            className={[
              "inline-block text-primary",
              reducedMotion ? "" : "splash-word-venation",
            ].join(" ")}
          >
            venation
          </span>
        </div>

        {/* 7. Tagline fades in and two rules grow outward from text (2400-2800ms) */}
        <div className="mt-4 flex items-center gap-3.5">
          <span
            aria-hidden="true"
            className={[
              "h-px w-8 sm:w-11 bg-border",
              reducedMotion ? "" : "splash-rule-left",
            ].join(" ")}
          />
          <span
            className={[
              "font-sans text-xs sm:text-[13px] font-medium uppercase tracking-[0.26em] text-primary",
              reducedMotion ? "" : "splash-tagline",
            ].join(" ")}
          >
            SPOT IT. FIX IT. PROVE IT.
          </span>
          <span
            aria-hidden="true"
            className={[
              "h-px w-8 sm:w-11 bg-border",
              reducedMotion ? "" : "splash-rule-right",
            ].join(" ")}
          />
        </div>
      </div>
    </div>
  );
}
