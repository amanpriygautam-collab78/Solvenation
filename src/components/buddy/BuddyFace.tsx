"use client";

import { useEffect, useState } from "react";
import type { BuddyExpression } from "@/types";

interface BuddyFaceProps {
  expression: BuddyExpression;
  /** Calm Serious Zone mode: neutral smile only, no extra motion or props */
  calm?: boolean;
  /** Normalized cursor gaze offset (-1..1) used in idle */
  gazeX?: number;
  gazeY?: number;
  size?: number;
  className?: string;
}

export function BuddyFace({
  expression,
  calm = false,
  gazeX = 0,
  gazeY = 0,
  size = 84,
  className = "",
}: BuddyFaceProps) {
  const [blinking, setBlinking] = useState(false);
  const [talkOpen, setTalkOpen] = useState(false);

  const activeExpr: BuddyExpression = calm ? "idle" : expression;

  // Natural blinking every 3-6 seconds (only when not calm/asleep/eyes-closed)
  useEffect(() => {
    if (calm) return;
    let blinkTimer: number | null = null;
    let reopenTimer: number | null = null;

    const schedule = () => {
      const delay = 3000 + Math.random() * 3000;
      blinkTimer = window.setTimeout(() => {
        setBlinking(true);
        reopenTimer = window.setTimeout(() => {
          setBlinking(false);
          schedule();
        }, 130);
      }, delay);
    };

    schedule();
    return () => {
      if (blinkTimer !== null) window.clearTimeout(blinkTimer);
      if (reopenTimer !== null) window.clearTimeout(reopenTimer);
    };
  }, [calm]);

  // Subtle mouth toggle while talking
  useEffect(() => {
    if (activeExpr !== "talking") {
      setTalkOpen(false);
      return;
    }
    const interval = window.setInterval(() => {
      setTalkOpen((prev) => !prev);
    }, 150);
    return () => window.clearInterval(interval);
  }, [activeExpr]);

  // Pupil offset clamped to +-2.2 SVG units
  const px = activeExpr === "idle" ? Math.max(-1, Math.min(1, gazeX)) * 2.2 : 0;
  const py = activeExpr === "idle" ? Math.max(-1, Math.min(1, gazeY)) * 1.8 : 0;

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      style={{ width: size, height: size }}
    >
      {/* "Give me a sec..." recovery speech bubble */}
      {activeExpr === "recovering" && !calm && (
        <span
          aria-live="polite"
          className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-border-strong bg-surface px-2.5 py-0.5 text-[11px] font-semibold text-text"
        >
          Give me a sec...
        </span>
      )}

      <svg
        width={size}
        height={size}
        viewBox="0 0 120 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="overflow-visible"
      >
        {/* Flat motion lines behind when thrown ("whee") */}
        {activeExpr === "whee" && (
          <g stroke="var(--color-primary)" strokeWidth="2.2" strokeLinecap="round">
            <path d="M10 46 L24 46" />
            <path d="M6 60 L20 60" />
            <path d="M12 74 L25 74" />
          </g>
        )}

        {/* Circling flat dots when dizzy or recovering */}
        {(activeExpr === "dizzy" || activeExpr === "recovering") && (
          <g>
            <circle cx="38" cy="14" r="3" fill="var(--color-sticker-marigold)" />
            <circle cx="60" cy="8" r="2.6" fill="var(--color-sticker-sky)" />
            <circle cx="82" cy="14" r="3" fill="var(--color-sticker-lime)" />
          </g>
        )}

        {/* Flat comic "bonk" mark made of simple shapes (no blood, no sparkles) */}
        {activeExpr === "ouch" && (
          <g stroke="var(--color-money)" strokeWidth="2.4" strokeLinecap="round">
            <path d="M90 24 L98 16" />
            <path d="M96 34 L106 32" />
            <path d="M84 18 L86 9" />
          </g>
        )}

        {/* Sleepy flat Z marks */}
        {activeExpr === "sleepy" && (
          <g
            stroke="var(--color-text-2)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M90 34 H98 L90 42 H98" />
            <path d="M101 22 H107 L101 28 H107" />
          </g>
        )}

        {/* Thinking flat dots */}
        {activeExpr === "thinking" && (
          <g fill="var(--color-primary)">
            <circle cx="92" cy="30" r="2.4" />
            <circle cx="100" cy="24" r="3.2" />
          </g>
        )}

        {/* Tiny two-leaf sprout at tip */}
        <g
          transform={
            activeExpr === "sleepy" || activeExpr === "recovering"
              ? "rotate(16 60 24)"
              : activeExpr === "nervous" || activeExpr === "falling"
                ? "translate(0 -2)"
                : undefined
          }
        >
          <path
            d="M60 25 L60 15"
            stroke="var(--color-primary)"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M60 18 C54 12 48 12 46 16 C50 20 55 21 60 18Z"
            fill="var(--color-primary)"
          />
          <path
            d="M60 17 C65 10 72 10 74 14 C70 19 65 20 60 17Z"
            fill="var(--color-primary)"
          />
        </g>

        {/* Short stem at bottom */}
        <path
          d="M60 99 L60 112"
          stroke="var(--color-primary)"
          strokeWidth="3.2"
          strokeLinecap="round"
        />

        {/* Neem leaf body */}
        <path
          d="M60 24 C89 44 89 81 60 102 C31 81 31 44 60 24Z"
          fill="var(--color-primary-tint)"
          stroke="var(--color-primary)"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />

        {/* Subtle lower vein hints */}
        <path
          d="M60 100 L60 86"
          stroke="var(--color-primary)"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path
          d="M60 92 Q52 88 48 82"
          stroke="var(--color-primary)"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <path
          d="M60 92 Q68 88 72 82"
          stroke="var(--color-primary)"
          strokeWidth="1.4"
          strokeLinecap="round"
        />

        {/* Flat cheeks */}
        <circle cx="42" cy="68" r="3.6" fill="var(--color-sticker-peach)" />
        <circle cx="78" cy="68" r="3.6" fill="var(--color-sticker-peach)" />

        {/* Flat sweat drop when lifted high (nervous) */}
        {activeExpr === "nervous" && (
          <path
            d="M80 42 C83 47 83 51 80 51 C77 51 77 47 80 42Z"
            fill="var(--color-sticker-sky)"
            stroke="var(--color-primary)"
            strokeWidth="1.2"
          />
        )}

        {/* ===============================================================
            EYES & BROWS (15 expressions)
           =============================================================== */}
        {activeExpr === "dizzy" ? (
          <g stroke="var(--color-text)" strokeWidth="2" strokeLinecap="round">
            <circle cx="49" cy="58" r="4.5" />
            <circle cx="49" cy="58" r="1.8" />
            <circle cx="71" cy="58" r="4.5" />
            <circle cx="71" cy="58" r="1.8" />
          </g>
        ) : activeExpr === "ouch" ? (
          <g
            stroke="var(--color-text)"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M45 55 L52 59 L45 63" />
            <path d="M75 55 L68 59 L75 63" />
          </g>
        ) : activeExpr === "oof" ? (
          <g>
            <path
              d="M45 55 L52 59 L45 63"
              stroke="var(--color-text)"
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="71" cy="59" r="3.2" fill="var(--color-text)" />
            <circle cx="72" cy="57.8" r="1" fill="var(--color-surface)" />
          </g>
        ) : activeExpr === "tickled" || activeExpr === "whee" || activeExpr === "happy" ? (
          <g stroke="var(--color-text)" strokeWidth="2.5" strokeLinecap="round">
            <path d="M45 60 Q49.5 54 54 60" />
            <path d="M66 60 Q70.5 54 75 60" />
          </g>
        ) : activeExpr === "sleepy" || activeExpr === "recovering" || blinking ? (
          <g stroke="var(--color-text)" strokeWidth="2.3" strokeLinecap="round">
            <path d="M45 59 Q49.5 62.5 54 59" />
            <path d="M66 59 Q70.5 62.5 75 59" />
          </g>
        ) : activeExpr === "grabbed" || activeExpr === "falling" ? (
          <g>
            {/* Raised brows */}
            <path
              d="M45 50 Q49.5 47 54 50"
              stroke="var(--color-text)"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
            <path
              d="M66 50 Q70.5 47 75 50"
              stroke="var(--color-text)"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
            {/* Wide dot eyes with highlights */}
            <circle cx="49.5" cy="58" r="4" fill="var(--color-text)" />
            <circle cx="51" cy="56.6" r="1.3" fill="var(--color-surface)" />
            <circle cx="70.5" cy="58" r="4" fill="var(--color-text)" />
            <circle cx="72" cy="56.6" r="1.3" fill="var(--color-surface)" />
          </g>
        ) : activeExpr === "nervous" ? (
          <g>
            <path
              d="M45 52 L53 49"
              stroke="var(--color-text)"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <path
              d="M75 52 L67 49"
              stroke="var(--color-text)"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <circle cx="48" cy="59" r="3.2" fill="var(--color-text)" />
            <circle cx="49" cy="57.8" r="1" fill="var(--color-surface)" />
            <circle cx="69" cy="59" r="3.2" fill="var(--color-text)" />
            <circle cx="70" cy="57.8" r="1" fill="var(--color-surface)" />
          </g>
        ) : (
          /* idle, landed, thinking, talking */
          <g>
            {activeExpr === "thinking" && (
              <path
                d="M66 51 Q70.5 48 75 51"
                stroke="var(--color-text)"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            )}
            <circle
              cx={49.5 + px}
              cy={58.5 + py}
              r="3.2"
              fill="var(--color-text)"
            />
            <circle
              cx={50.6 + px}
              cy={57.3 + py}
              r="1.05"
              fill="var(--color-surface)"
            />
            <circle
              cx={70.5 + px}
              cy={58.5 + py}
              r="3.2"
              fill="var(--color-text)"
            />
            <circle
              cx={71.6 + px}
              cy={57.3 + py}
              r="1.05"
              fill="var(--color-surface)"
            />
          </g>
        )}

        {/* ===============================================================
            MOUTH (15 expressions)
           =============================================================== */}
        {activeExpr === "grabbed" || activeExpr === "falling" || activeExpr === "sleepy" ? (
          <circle
            cx="60"
            cy="71"
            r={activeExpr === "sleepy" ? 2.8 : 3.6}
            stroke="var(--color-text)"
            strokeWidth="2.2"
          />
        ) : activeExpr === "nervous" || activeExpr === "oof" || activeExpr === "dizzy" ? (
          <path
            d="M53 71 Q56.5 68 60 71 Q63.5 74 67 71"
            stroke="var(--color-text)"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        ) : activeExpr === "ouch" ? (
          <path
            d="M53 73 Q60 67 67 73"
            stroke="var(--color-text)"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
        ) : activeExpr === "recovering" ? (
          <path
            d="M55 71 H65"
            stroke="var(--color-text)"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        ) : activeExpr === "whee" || activeExpr === "tickled" ? (
          <path
            d="M51 67 Q60 78 69 67 Z"
            fill="var(--color-primary)"
            stroke="var(--color-text)"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        ) : activeExpr === "talking" ? (
          talkOpen ? (
            <ellipse
              cx="60"
              cy="71"
              rx="4.6"
              ry="3.4"
              fill="var(--color-primary)"
              stroke="var(--color-text)"
              strokeWidth="2"
            />
          ) : (
            <path
              d="M54 70 Q60 74 66 70"
              stroke="var(--color-text)"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          )
        ) : activeExpr === "thinking" ? (
          <path
            d="M56 71 Q60 70 65 72"
            stroke="var(--color-text)"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        ) : (
          /* idle, happy, landed */
          <path
            d={
              activeExpr === "happy" || activeExpr === "landed"
                ? "M52 68 Q60 76 68 68"
                : "M54 69 Q60 74 66 69"
            }
            stroke="var(--color-text)"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
        )}
      </svg>
    </div>
  );
}
