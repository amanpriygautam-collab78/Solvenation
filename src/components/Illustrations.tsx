/**
 * Simple flat SVG spot illustrations in the Solvenation palette.
 * Flat colours only (CSS variables, zero gradients, zero hard-coded hex).
 * Designed as consistent placeholders for a human illustrator later.
 */

export function WavyUnderline({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 140 16"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      preserveAspectRatio="none"
      className={className}
    >
      <path
        d="M3 10.5 C19 3.5, 34 14.5, 51 8.5 C68 2.5, 84 14, 102 8 C117 3, 129 10, 137 7"
        stroke="var(--color-sticker-marigold)"
        strokeWidth="4.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Step 1: Notice board with pinned civic notes */
export function NoticeBoardIllustration({
  className = "",
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 160 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Community notice board with pinned problem notes"
      className={className}
    >
      {/* Flat pastel backdrop blob */}
      <path
        d="M22 64 C20 30, 56 14, 96 18 C134 22, 148 52, 138 82 C128 108, 76 112, 44 102 C26 96, 24 82, 22 64Z"
        fill="var(--color-primary-tint)"
      />
      {/* Board frame */}
      <rect
        x="30"
        y="24"
        width="100"
        height="72"
        rx="10"
        fill="var(--color-surface)"
        stroke="var(--color-text)"
        strokeWidth="2.2"
      />
      {/* Pinned marigold note */}
      <g transform="rotate(-3 56 54)">
        <rect
          x="40"
          y="36"
          width="34"
          height="30"
          rx="4"
          fill="var(--color-sticker-marigold)"
          stroke="var(--color-text)"
          strokeWidth="1.6"
        />
        <circle cx="57" cy="40" r="2.2" fill="var(--color-money)" />
        <path
          d="M46 49h20M46 55h14"
          stroke="var(--color-on-sticker)"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </g>
      {/* Pinned sky note */}
      <g transform="rotate(2 102 52)">
        <rect
          x="84"
          y="35"
          width="36"
          height="28"
          rx="4"
          fill="var(--color-sticker-sky)"
          stroke="var(--color-text)"
          strokeWidth="1.6"
        />
        <circle cx="102" cy="39" r="2.2" fill="var(--color-primary)" />
        <path
          d="M90 48h22M90 54h16"
          stroke="var(--color-on-sticker)"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </g>
      {/* Pinned peach note */}
      <rect
        x="62"
        y="66"
        width="44"
        height="22"
        rx="4"
        fill="var(--color-sticker-peach)"
        stroke="var(--color-text)"
        strokeWidth="1.6"
      />
      <circle cx="84" cy="70" r="2" fill="var(--color-primary)" />
      <path
        d="M70 78h26"
        stroke="var(--color-on-sticker)"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Step 2: Phone with chat bubble & local software tool */
export function PhoneChatIllustration({
  className = "",
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 160 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Phone with local builder chat bubble"
      className={className}
    >
      {/* Flat pastel backdrop blob */}
      <path
        d="M28 54 C32 22, 74 12, 110 24 C140 34, 146 68, 128 92 C110 112, 58 112, 36 94 C24 84, 25 68, 28 54Z"
        fill="var(--color-sticker-lavender)"
        opacity="0.45"
      />
      {/* Phone body */}
      <rect
        x="48"
        y="20"
        width="46"
        height="82"
        rx="10"
        fill="var(--color-surface)"
        stroke="var(--color-text)"
        strokeWidth="2.2"
      />
      <rect
        x="54"
        y="30"
        width="34"
        height="58"
        rx="4"
        fill="var(--color-sunken)"
      />
      <circle cx="71" cy="95" r="2.2" fill="var(--color-text)" />
      {/* Mini lines inside phone */}
      <rect
        x="59"
        y="38"
        width="24"
        height="8"
        rx="4"
        fill="var(--color-primary-tint)"
      />
      <rect
        x="59"
        y="52"
        width="18"
        height="6"
        rx="3"
        fill="var(--color-border-strong)"
      />
      <rect
        x="59"
        y="64"
        width="24"
        height="16"
        rx="4"
        fill="var(--color-sticker-lime)"
      />
      {/* Chat bubble overlapping right */}
      <path
        d="M84 36 C84 30, 89 26, 95 26 H124 C130 26, 134 30, 134 36 V52 C134 58, 130 62, 124 62 H102 L91 70 V62 H95 C89 62, 84 58, 84 52 Z"
        fill="var(--color-sticker-sky)"
        stroke="var(--color-text)"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M95 40h28M95 48h18"
        stroke="var(--color-on-sticker)"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Step 3: Approved steps checklist & verified release */
export function ApprovedStepIllustration({
  className = "",
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 160 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Checklist showing approved step and safe payment release"
      className={className}
    >
      {/* Flat pastel backdrop blob */}
      <path
        d="M24 66 C20 34, 52 14, 94 20 C130 26, 146 56, 134 86 C122 110, 68 112, 40 98 C26 91, 26 80, 24 66Z"
        fill="var(--color-money-tint)"
      />
      {/* Checklist card */}
      <rect
        x="36"
        y="22"
        width="74"
        height="78"
        rx="10"
        fill="var(--color-surface)"
        stroke="var(--color-text)"
        strokeWidth="2.2"
      />
      {/* Row 1 checked */}
      <circle cx="52" cy="42" r="6" fill="var(--color-primary)" />
      <path
        d="M49.5 42l1.8 1.8 3.4-3.6"
        stroke="var(--color-on-primary)"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M65 42h32"
        stroke="var(--color-text)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      {/* Row 2 checked */}
      <circle cx="52" cy="61" r="6" fill="var(--color-primary)" />
      <path
        d="M49.5 61l1.8 1.8 3.4-3.6"
        stroke="var(--color-on-primary)"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M65 61h28"
        stroke="var(--color-text)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      {/* Row 3 in progress */}
      <circle
        cx="52"
        cy="80"
        r="6"
        fill="var(--color-sticker-marigold)"
        stroke="var(--color-text)"
        strokeWidth="1.5"
      />
      <path
        d="M65 80h24"
        stroke="var(--color-text-2)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      {/* Approved coin / badge */}
      <circle
        cx="116"
        cy="74"
        r="19"
        fill="var(--color-sticker-lime)"
        stroke="var(--color-text)"
        strokeWidth="2.2"
      />
      <path
        d="M108 74.5l5.2 5.2 10.5-11"
        stroke="var(--color-on-sticker)"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
