export type BuddyMood = "wave" | "cheer" | "sleepy" | "confused";

export interface BuddyProps {
  mood: BuddyMood;
  size?: number;
  className?: string;
  decorative?: boolean;
}

const MOOD_LABELS: Record<BuddyMood, string> = {
  wave: "Buddy the neem leaf waving hello",
  cheer: "Buddy the neem leaf cheering happily",
  sleepy: "Buddy the neem leaf feeling sleepy",
  confused: "Buddy the neem leaf looking puzzled",
};

export function Buddy({
  mood,
  size = 96,
  className = "",
  decorative = false,
}: BuddyProps) {
  const sproutTransform =
    mood === "sleepy"
      ? "rotate(18 60 24)"
      : mood === "confused"
        ? "rotate(-14 60 24)"
        : mood === "cheer"
          ? "translate(0 -2)"
          : undefined;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : MOOD_LABELS[mood]}
      aria-hidden={decorative ? true : undefined}
    >
      {/* Tiny two-leaf sprout at the tip */}
      <g transform={sproutTransform}>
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

      {/* Arms behind/beside body depending on mood */}
      {mood === "wave" && (
        <g>
          {/* Left relaxed arm */}
          <path
            d="M34 66 Q24 72 22 80"
            stroke="var(--color-primary)"
            strokeWidth="3"
            strokeLinecap="round"
          />
          {/* Right waving arm */}
          <path
            d="M86 64 Q98 54 102 42"
            stroke="var(--color-primary)"
            strokeWidth="3"
            strokeLinecap="round"
          />
          {/* Subtle wave motion ticks */}
          <path
            d="M106 36 Q110 41 108 46"
            stroke="var(--color-primary)"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </g>
      )}

      {mood === "cheer" && (
        <g>
          {/* Both arms raised in celebration */}
          <path
            d="M34 62 Q21 50 18 36"
            stroke="var(--color-primary)"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M86 62 Q99 50 102 36"
            stroke="var(--color-primary)"
            strokeWidth="3"
            strokeLinecap="round"
          />
          {/* Flat celebratory accent dots */}
          <circle cx="16" cy="27" r="2.8" fill="var(--color-sticker-marigold)" />
          <circle cx="104" cy="27" r="2.8" fill="var(--color-sticker-lime)" />
        </g>
      )}

      {mood === "sleepy" && (
        <g>
          {/* Relaxed tucked arms */}
          <path
            d="M35 68 Q26 76 28 84"
            stroke="var(--color-primary)"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path
            d="M85 68 Q94 76 92 84"
            stroke="var(--color-primary)"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          {/* Tiny flat Zzz marks */}
          <path
            d="M91 34 H99 L91 42 H99"
            stroke="var(--color-text-2)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M102 22 H108 L102 28 H108"
            stroke="var(--color-text-2)"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}

      {mood === "confused" && (
        <g>
          {/* Left arm out, right hand near chin */}
          <path
            d="M34 66 Q24 68 20 62"
            stroke="var(--color-primary)"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path
            d="M85 68 Q95 72 90 80"
            stroke="var(--color-primary)"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          {/* Flat question mark */}
          <path
            d="M95 27 C95 23 102 23 102 27 C102 30 98.5 31 98.5 34"
            stroke="var(--color-text-2)"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <circle cx="98.5" cy="39" r="1.4" fill="var(--color-text-2)" />
        </g>
      )}

      {/* Stem at bottom */}
      <path
        d="M60 100 L60 110"
        stroke="var(--color-primary)"
        strokeWidth="3"
        strokeLinecap="round"
      />

      {/* Neem leaf body (flat fill + crisp outline) */}
      <path
        d="M60 24 C89 44 89 81 60 102 C31 81 31 44 60 24Z"
        fill="var(--color-primary-tint)"
        stroke="var(--color-primary)"
        strokeWidth="2.8"
        strokeLinejoin="round"
      />

      {/* Subtle lower leaf vein lines */}
      <path
        d="M60 100 L60 85"
        stroke="var(--color-primary)"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M60 92 Q52 88 48 82"
        stroke="var(--color-primary)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M60 92 Q68 88 72 82"
        stroke="var(--color-primary)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />

      {/* Flat peach cheek dots */}
      <circle cx="43" cy="67" r="3.4" fill="var(--color-sticker-peach)" />
      <circle cx="77" cy="67" r="3.4" fill="var(--color-sticker-peach)" />

      {/* Facial expressions */}
      {mood === "wave" && (
        <g>
          <circle cx="50" cy="59" r="3" fill="var(--color-text)" />
          <circle cx="70" cy="59" r="3" fill="var(--color-text)" />
          <path
            d="M53 69 Q60 75 67 69"
            stroke="var(--color-text)"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </g>
      )}

      {mood === "cheer" && (
        <g>
          <path
            d="M46 60 Q50 54 54 60"
            stroke="var(--color-text)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path
            d="M66 60 Q70 54 74 60"
            stroke="var(--color-text)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path
            d="M52 68 Q60 78 68 68 Z"
            fill="var(--color-primary)"
            stroke="var(--color-text)"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </g>
      )}

      {mood === "sleepy" && (
        <g>
          <path
            d="M46 60 Q50 63 54 60"
            stroke="var(--color-text)"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M66 60 Q70 63 74 60"
            stroke="var(--color-text)"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <circle
            cx="60"
            cy="71"
            r="3"
            stroke="var(--color-text)"
            strokeWidth="2.2"
          />
        </g>
      )}

      {mood === "confused" && (
        <g>
          <circle cx="50" cy="60" r="3" fill="var(--color-text)" />
          <circle cx="70" cy="58" r="2.6" fill="var(--color-text)" />
          <path
            d="M66 52 Q70 49 74 52"
            stroke="var(--color-text)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M54 71 Q57 68 60 71 Q63 74 66 71"
            stroke="var(--color-text)"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </g>
      )}
    </svg>
  );
}
