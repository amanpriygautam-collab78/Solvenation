"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatIndianNumber, formatInr } from "@/lib/format";
import {
  isSeriousTopic,
  type Builder,
  type Checker,
  type Fixed,
  type Funder,
  type Problem,
} from "@/types";
import { useAppState } from "./AppStateProvider";
import { Buddy } from "./Buddy";
import { ConfettiBurst } from "./ConfettiBurst";
import { Logo } from "./Logo";
import { StatusPill } from "./StatusPill";
import { TopicTag } from "./TopicTag";

interface FixedDetailClientProps {
  fixed: Fixed;
  problem: Problem | null;
  builder: Builder | null;
  funder: Funder | null;
  checker: Checker | null;
}

export function FixedDetailClient({
  fixed,
  problem,
  builder,
  funder,
  checker,
}: FixedDetailClientProps) {
  const { showToast } = useAppState();
  const serious = isSeriousTopic(fixed.topic);

  // First-time session celebration
  const [showCelebration, setShowCelebration] = useState(false);
  const [confettiActive, setConfettiActive] = useState(false);

  // Before / After slider (0 = full Before, 100 = full After)
  const [sliderPos, setSliderPos] = useState(50);

  // Reopen state (calm)
  const [reopened, setReopened] = useState(false);
  const [reopenOpen, setReopenOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState("");

  useEffect(() => {
    const key = `solvenation_fixed_celebrated_${fixed.id}`;
    try {
      const already = window.sessionStorage.getItem(key) === "1";
      if (!already) {
        window.sessionStorage.setItem(key, "1");
        setShowCelebration(true);
        if (!serious) {
          setConfettiActive(true);
          const timer = window.setTimeout(() => setConfettiActive(false), 1000);
          return () => window.clearTimeout(timer);
        }
      }
    } catch {
      // Ignore storage access errors
    }
  }, [fixed.id, serious]);

  const handleReopenSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reopenReason.trim()) return;
    setReopened(true);
    setReopenOpen(false);
    setReopenReason("");
    showToast("Demo only — problem marked Reopened for local checker review.");
  };

  const checklist = problem?.whatCountsAsFixed ?? [
    "Software solved the core daily bottleneck verified by residents.",
    "Worked cleanly on everyday phones with plain local-language labels.",
    "Ran reliably for 30 consecutive days with real local users.",
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center justify-between">
        <Link
          href="/fixed"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:text-primary-hover"
        >
          <span aria-hidden="true">&larr;</span>
          <span>All fixed problems</span>
        </Link>
        <Link
          href={`/funder/impact/${fixed.id}`}
          className="text-sm font-semibold text-primary underline decoration-border-strong underline-offset-4 hover:text-primary-hover"
        >
          Printable impact report
        </Link>
      </nav>

      {/* First-visit celebration banner */}
      {showCelebration && !serious && (
        <div
          role="status"
          className="relative flex flex-wrap items-center justify-between gap-4 rounded-[16px] border border-primary bg-primary-tint px-6 py-4"
        >
          <ConfettiBurst active={confettiActive} />
          <div className="flex items-center gap-4">
            <Buddy mood="cheer" size={64} />
            <div>
              <p className="font-serif text-xl text-primary">
                Fixed. Someone&rsquo;s day just got easier.
              </p>
              <p className="text-sm text-text">
                Verified over 30 real-world days in {fixed.city}.
              </p>
            </div>
          </div>
        </div>
      )}

      {showCelebration && serious && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-[16px] border border-primary bg-primary-tint px-5 py-3.5 text-sm font-semibold text-primary"
        >
          <span aria-hidden="true" className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs text-on-primary">
            ✓
          </span>
          <span>Verified fixed across 30 live days in {fixed.city}.</span>
        </div>
      )}

      {/* Header + Fixed & Proven Stamp */}
      <header className="rounded-[16px] border border-border bg-surface p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <TopicTag topic={fixed.topic} />
              <StatusPill status={reopened ? "Reopened" : "Fixed"} />
              <span className="text-sm font-medium text-text-2">
                {fixed.city}, {fixed.state} &middot; Confirmed {fixed.fixedAt}
              </span>
            </div>
            <h1 className="mt-4 font-serif text-3xl font-normal leading-tight text-text sm:text-4xl">
              {fixed.title}
            </h1>
            <p className="mt-3 text-base leading-relaxed text-text-2">
              {fixed.proofSummary}
            </p>
          </div>
          <Logo variant="stamp" size={108} className="shrink-0" />
        </div>

        {/* Key metrics */}
        <div className="mt-6 grid grid-cols-2 gap-3 border-t border-border pt-6 sm:grid-cols-4">
          <div className="rounded-xl border border-border bg-bg p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-text-2">
              Total cost
            </p>
            <p className="mt-1 font-serif text-2xl text-money">
              {formatInr(fixed.costInr)}
            </p>
            <p className="text-[11px] text-text-2">
              incl. 15% fee ({formatInr(fixed.siteFeeInr)})
            </p>
          </div>
          <div className="rounded-xl border border-border bg-bg p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-text-2">
              Time taken
            </p>
            <p className="mt-1 font-serif text-2xl text-text">
              {fixed.timeTakenDays} days
            </p>
            <p className="text-[11px] text-text-2">including 30-day run</p>
          </div>
          <div className="rounded-xl border border-border bg-bg p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-text-2">
              Builder
            </p>
            <p className="mt-1 text-base font-semibold text-primary">
              {builder ? (
                <Link
                  href={`/profile/${builder.id}`}
                  className="hover:underline"
                >
                  {builder.name}
                </Link>
              ) : (
                "Local builder"
              )}
            </p>
            <p className="text-[11px] text-text-2">
              {builder?.level ?? "Verified"}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-bg p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-text-2">
              Funder
            </p>
            <p className="mt-1 text-base font-semibold text-primary">
              {funder ? (
                <Link href={`/funders/${funder.id}`} className="hover:underline">
                  {funder.name}
                </Link>
              ) : (
                "Local funder"
              )}
            </p>
            <p className="text-[11px] text-text-2">{funder?.kind ?? "Partner"}</p>
          </div>
        </div>
      </header>

      {/* ===================================================================
          BEFORE & AFTER INTERACTIVE SLIDER (flat SVG mock scenes, no stock photos)
         =================================================================== */}
      <section className="rounded-[16px] border border-border bg-surface p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-2xl font-normal text-text">
              Before &amp; After
            </h2>
            <p className="mt-0.5 text-sm text-text-2">
              Drag the slider to compare how this worked before and after the
              fix.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {[
              { label: "Before", val: 0 },
              { label: "Split", val: 50 },
              { label: "After", val: 100 },
            ].map((btn) => (
              <button
                key={btn.label}
                type="button"
                onClick={() => setSliderPos(btn.val)}
                className={[
                  "rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer",
                  sliderPos === btn.val
                    ? "border-primary bg-primary text-on-primary"
                    : "border-border bg-bg text-text-2 hover:text-text",
                ].join(" ")}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        {/* Visual comparison frame */}
        <div className="relative mt-5 aspect-[16/9] w-full overflow-hidden rounded-2xl border border-border bg-bg select-none">
          {/* BEFORE layer (full width base) */}
          <div className="absolute inset-0">
            <BeforeSceneSvg city={fixed.city} />
          </div>

          {/* AFTER layer (clipped from left based on sliderPos) */}
          <div
            className="absolute inset-0"
            style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
          >
            <AfterSceneSvg city={fixed.city} />
          </div>

          {/* Divider line */}
          <div
            aria-hidden="true"
            style={{ left: `${sliderPos}%` }}
            className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-text"
          >
            <span className="absolute top-1/2 left-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-text bg-surface text-xs font-bold text-text">
              &#8596;
            </span>
          </div>
        </div>

        {/* Accessible range slider */}
        <div className="mt-4">
          <label className="flex items-center gap-3 text-xs font-semibold text-text-2">
            <span>Before</span>
            <input
              type="range"
              min={0}
              max={100}
              value={sliderPos}
              onChange={(e) => setSliderPos(Number(e.target.value))}
              aria-label="Compare before and after view"
              className="h-2 flex-1 accent-primary cursor-pointer"
            />
            <span>After</span>
          </label>
        </div>

        {/* Text summary of Before & After */}
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-border bg-bg p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-text-2">
              Before
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-text">
              {fixed.beforeText}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-primary-tint p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-primary">
              After
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-text">
              {fixed.afterText}
            </p>
          </div>
        </div>
      </section>

      {/* 30-day trial numbers + Local checker confirmation badge */}
      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-[16px] border border-border bg-surface p-6">
          <h2 className="font-serif text-2xl font-normal text-text">
            30-day trial numbers
          </h2>
          <p className="mt-1 text-sm text-text-2">
            Measured during the mandatory 30-day live run before final payment
            released.
          </p>
          <div className="mt-4 grid grid-cols-3 gap-2.5">
            <div className="rounded-xl border border-border bg-bg p-3.5 text-center">
              <p className="font-serif text-2xl text-primary">30/30</p>
              <p className="mt-0.5 text-xs text-text-2">Days live</p>
            </div>
            <div className="rounded-xl border border-border bg-bg p-3.5 text-center">
              <p className="font-serif text-2xl text-text">
                {formatIndianNumber(fixed.peopleHelped)}+
              </p>
              <p className="mt-0.5 text-xs text-text-2">People helped</p>
            </div>
            <div className="rounded-xl border border-border bg-bg p-3.5 text-center">
              <p className="font-serif text-2xl text-primary">94%</p>
              <p className="mt-0.5 text-xs text-text-2">Checks passed</p>
            </div>
          </div>
        </section>

        <section className="rounded-[16px] border border-border bg-surface p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-serif text-2xl font-normal text-text">
              Local checker sign-off
            </h2>
            <span className="rounded-full bg-sticker-marigold px-3 py-0.5 text-xs font-bold text-on-sticker">
              ✓ Sharp Eye verified
            </span>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-text">
            Confirmed on the ground by{" "}
            <strong>{checker?.name ?? "Independent local checker"}</strong> (
            {checker?.city ?? fixed.city} &middot;{" "}
            {checker?.accuracyPercent ?? 97}% check accuracy).
          </p>
          <p className="mt-2 text-xs text-text-2">
            Independent verification — nobody can check or approve their own
            work.
          </p>
        </section>
      </div>

      {/* What counts as fixed (ticked off) */}
      <section className="rounded-[16px] border border-border bg-surface p-6">
        <h2 className="font-serif text-2xl font-normal text-text">
          What counts as fixed (all ticked off)
        </h2>
        <ul className="mt-4 space-y-2.5">
          {checklist.map((item, idx) => (
            <li
              key={idx}
              className="flex items-start gap-3 rounded-xl border border-primary bg-primary-tint p-3.5"
            >
              <span
                aria-hidden="true"
                className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-primary text-xs font-bold text-on-primary"
              >
                ✓
              </span>
              <span className="text-sm font-medium text-text">{item}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Calm Reopen control */}
      <section className="rounded-[16px] border border-border bg-surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-serif text-xl font-normal text-text">
              Did this fix stop working?
            </h2>
            <p className="mt-1 text-sm text-text-2">
              Anyone in {fixed.city} can flag a regression so a local checker
              can review it.
            </p>
          </div>
          {!reopened && (
            <button
              type="button"
              onClick={() => setReopenOpen((prev) => !prev)}
              className="rounded-full border border-money bg-bg px-5 py-2 text-sm font-semibold text-money hover:bg-money-tint cursor-pointer"
            >
              Reopen problem
            </button>
          )}
        </div>

        {reopenOpen && !reopened && (
          <form
            onSubmit={handleReopenSubmit}
            className="mt-4 space-y-3 rounded-xl border border-money bg-money-tint p-4"
          >
            <label className="block text-xs font-semibold text-text">
              What stopped working?
            </label>
            <textarea
              rows={2}
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder="e.g. Alerts stopped arriving since Tuesday morning..."
              required
              className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-text focus:border-primary focus:outline-none"
            />
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="rounded-full bg-money px-4 py-1.5 text-xs font-semibold text-on-primary cursor-pointer"
              >
                Submit reopen request (demo)
              </button>
              <button
                type="button"
                onClick={() => setReopenOpen(false)}
                className="rounded-full border border-border bg-surface px-4 py-1.5 text-xs font-semibold text-text cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {reopened && (
          <p className="mt-3 text-sm font-semibold text-money">
            Marked as Reopened (demo) — queued for a local checker in{" "}
            {fixed.city}.
          </p>
        )}
      </section>
    </div>
  );
}

/** Flat SVG mock scene: Before (paper pile & 14-day queue) */
function BeforeSceneSvg({ city }: { city: string }) {
  return (
    <svg
      viewBox="0 0 640 360"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="h-full w-full"
      role="img"
      aria-label={`Before the fix in ${city}: slow manual paperwork and queues`}
    >
      <rect width="640" height="360" fill="var(--color-sunken)" />
      {/* Badge */}
      <rect
        x="24"
        y="22"
        width="92"
        height="28"
        rx="14"
        fill="var(--color-money-tint)"
        stroke="var(--color-money)"
        strokeWidth="1.5"
      />
      <text
        x="70"
        y="40"
        textAnchor="middle"
        fill="var(--color-money)"
        fontSize="12"
        fontWeight="700"
      >
        BEFORE
      </text>

      {/* Stacked overflowing paper trays */}
      <rect
        x="90"
        y="110"
        width="200"
        height="170"
        rx="12"
        fill="var(--color-surface)"
        stroke="var(--color-text)"
        strokeWidth="2.2"
      />
      <rect
        x="112"
        y="136"
        width="156"
        height="22"
        rx="6"
        fill="var(--color-sticker-peach)"
      />
      <rect
        x="112"
        y="168"
        width="140"
        height="22"
        rx="6"
        fill="var(--color-sticker-marigold)"
      />
      <rect
        x="112"
        y="200"
        width="156"
        height="22"
        rx="6"
        fill="var(--color-sticker-hibiscus)"
      />
      <rect
        x="112"
        y="232"
        width="124"
        height="22"
        rx="6"
        fill="var(--color-border)"
      />

      {/* Clock / waiting indicator */}
      <circle
        cx="450"
        cy="185"
        r="64"
        fill="var(--color-surface)"
        stroke="var(--color-money)"
        strokeWidth="2.5"
      />
      <path
        d="M450 150v38l24 14"
        stroke="var(--color-money)"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <text
        x="450"
        y="282"
        textAnchor="middle"
        fill="var(--color-text)"
        fontSize="15"
        fontWeight="600"
      >
        Weeks of manual routing
      </text>
    </svg>
  );
}

/** Flat SVG mock scene: After (clean sorted queues & verified ticks) */
function AfterSceneSvg({ city }: { city: string }) {
  return (
    <svg
      viewBox="0 0 640 360"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="h-full w-full"
      role="img"
      aria-label={`After the fix in ${city}: clean automated routing and fast responses`}
    >
      <rect width="640" height="360" fill="var(--color-primary-tint)" />
      {/* Badge */}
      <rect
        x="524"
        y="22"
        width="92"
        height="28"
        rx="14"
        fill="var(--color-primary)"
      />
      <text
        x="570"
        y="40"
        textAnchor="middle"
        fill="var(--color-on-primary)"
        fontSize="12"
        fontWeight="700"
      >
        AFTER
      </text>

      {/* Clean sorted dashboard */}
      <rect
        x="90"
        y="96"
        width="460"
        height="196"
        rx="14"
        fill="var(--color-surface)"
        stroke="var(--color-primary)"
        strokeWidth="2.4"
      />
      {/* 3 neat columns */}
      {[118, 258, 398].map((x, idx) => (
        <g key={x}>
          <rect
            x={x}
            y="124"
            width="124"
            height="140"
            rx="10"
            fill="var(--color-bg)"
            stroke="var(--color-border-strong)"
            strokeWidth="1.5"
          />
          <circle
            cx={x + 62}
            cy="164"
            r="18"
            fill={
              idx === 0
                ? "var(--color-sticker-lime)"
                : idx === 1
                  ? "var(--color-sticker-sky)"
                  : "var(--color-sticker-marigold)"
            }
          />
          <path
            d={`M${x + 54} 164l5.5 5.5 11-11`}
            stroke="var(--color-on-sticker)"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect
            x={x + 22}
            y="200"
            width="80"
            height="10"
            rx="5"
            fill="var(--color-primary)"
          />
          <rect
            x={x + 30}
            y="220"
            width="64"
            height="8"
            rx="4"
            fill="var(--color-border-strong)"
          />
        </g>
      ))}
      <text
        x="320"
        y="324"
        textAnchor="middle"
        fill="var(--color-primary)"
        fontSize="15"
        fontWeight="700"
      >
        Routed in hours &middot; Verified across 30 live days
      </text>
    </svg>
  );
}
