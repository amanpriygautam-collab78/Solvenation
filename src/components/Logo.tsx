import { useId } from "react";

export type LogoVariant = "mark" | "lockup" | "stamp";
export type LogoTheme = "auto" | "light" | "dark";

export interface LogoProps {
  variant?: LogoVariant;
  theme?: LogoTheme;
  size?: number;
  showTagline?: boolean;
  className?: string;
}

/**
 * Exact Solvenation logo geometry.
 * viewBox="230 0 220 220". Leaf group rotated 14deg around (340, 110).
 * Ring and sun are not rotated.
 */
export const LOGO_GEOMETRY = {
  viewBox: "230 0 220 220",
  ring: "M430.1 58 A104 104 0 1 1 375.6 12.3",
  sun: { cx: 406.8, cy: 30.3, r: 8 },
  leafTransform: "rotate(14 340 110)",
  leafOutline: "M340 20 C402 62 402 140 340 190 C278 140 278 62 340 20Z",
  stem: "M340 204 L340 32",
  veinPairs: [
    {
      index: 0,
      left: "M340 172 Q322 160 314 142",
      right: "M340 172 Q358 160 366 142",
      leftNode: { cx: 314, cy: 142, filled: false },
      rightNode: { cx: 366, cy: 142, filled: true },
    },
    {
      index: 1,
      left: "M340 146 Q318 130 304 108",
      right: "M340 146 Q362 130 376 108",
      leftNode: { cx: 304, cy: 108, filled: true },
      rightNode: { cx: 376, cy: 108, filled: true },
    },
    {
      index: 2,
      left: "M340 120 Q320 100 308 76",
      right: "M340 120 Q360 100 372 76",
      leftNode: { cx: 308, cy: 76, filled: false },
      rightNode: { cx: 372, cy: 76, filled: true },
    },
    {
      index: 3,
      left: "M340 94 Q328 76 320 50",
      right: "M340 94 Q352 76 360 50",
      leftNode: { cx: 320, cy: 50, filled: true },
      rightNode: { cx: 360, cy: 50, filled: true },
    },
    {
      index: 4,
      left: "M340 70 Q334 54 330 38",
      right: "M340 70 Q346 54 350 38",
      leftNode: { cx: 330, cy: 38, filled: false },
      rightNode: { cx: 350, cy: 38, filled: true },
    },
  ],
} as const;

export function LeafPaths() {
  return (
    <g transform={LOGO_GEOMETRY.leafTransform}>
      <path
        d={LOGO_GEOMETRY.leafOutline}
        stroke="var(--color-primary)"
        strokeWidth={2.6}
        fill="none"
        strokeLinejoin="round"
      />
      <path
        d={LOGO_GEOMETRY.stem}
        stroke="var(--color-primary)"
        strokeWidth={2.6}
        strokeLinecap="round"
        fill="none"
      />
      {LOGO_GEOMETRY.veinPairs.map((pair) => (
        <g key={pair.index}>
          <path
            d={pair.right}
            stroke="var(--color-primary)"
            strokeWidth={1.7}
            fill="none"
            strokeLinecap="round"
          />
          <path
            d={pair.left}
            stroke="var(--color-primary)"
            strokeWidth={1.7}
            fill="none"
            strokeLinecap="round"
          />
          {pair.rightNode.filled ? (
            <circle
              cx={pair.rightNode.cx}
              cy={pair.rightNode.cy}
              r={3.4}
              fill="var(--color-primary)"
            />
          ) : (
            <circle
              cx={pair.rightNode.cx}
              cy={pair.rightNode.cy}
              r={3.2}
              stroke="var(--color-primary)"
              strokeWidth={1.6}
              fill="none"
            />
          )}
          {pair.leftNode.filled ? (
            <circle
              cx={pair.leftNode.cx}
              cy={pair.leftNode.cy}
              r={3.4}
              fill="var(--color-primary)"
            />
          ) : (
            <circle
              cx={pair.leftNode.cx}
              cy={pair.leftNode.cy}
              r={3.2}
              stroke="var(--color-primary)"
              strokeWidth={1.6}
              fill="none"
            />
          )}
        </g>
      ))}
    </g>
  );
}

function LogoMark({ size = 120 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox={LOGO_GEOMETRY.viewBox}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Solvenation logo mark"
    >
      <path
        d={LOGO_GEOMETRY.ring}
        stroke="var(--color-text)"
        strokeWidth={1.5}
        strokeLinecap="round"
        fill="none"
      />
      <circle
        cx={LOGO_GEOMETRY.sun.cx}
        cy={LOGO_GEOMETRY.sun.cy}
        r={LOGO_GEOMETRY.sun.r}
        fill="var(--color-sun)"
      />
      <LeafPaths />
    </svg>
  );
}

function LogoStamp({ size = 160 }: { size?: number }) {
  const uid = useId();
  const topArcId = `${uid}-top-arc`;
  const bottomArcId = `${uid}-bottom-arc`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 240 240"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Solvenation Fixed and Proven stamp"
    >
      <defs>
        {/* Top arc: clockwise from left to right */}
        <path
          id={topArcId}
          d="M 38,120 A 82,82 0 1,1 202,120"
          fill="none"
        />
        {/* Bottom arc: counter-clockwise from left to right so text reads upright */}
        <path
          id={bottomArcId}
          d="M 32,120 A 88,88 0 0,0 208,120"
          fill="none"
        />
      </defs>

      {/* Subtle paper fill inside stamp */}
      <circle cx="120" cy="120" r="114" fill="var(--color-bg)" />

      {/* Outer double ring */}
      <circle
        cx="120"
        cy="120"
        r="112"
        stroke="var(--color-text)"
        strokeWidth="2.8"
        fill="none"
      />
      <circle
        cx="120"
        cy="120"
        r="106"
        stroke="var(--color-text)"
        strokeWidth="1.2"
        fill="none"
      />

      {/* Inner ring */}
      <circle
        cx="120"
        cy="120"
        r="68"
        stroke="var(--color-text)"
        strokeWidth="1.2"
        fill="none"
      />

      {/* Two sun-coloured dots at 9 o'clock and 3 o'clock */}
      <circle cx="32" cy="120" r="3.6" fill="var(--color-sun)" />
      <circle cx="208" cy="120" r="3.6" fill="var(--color-sun)" />

      {/* Top arc text */}
      <text
        fill="var(--color-text)"
        fontSize="19"
        letterSpacing="5.2"
        style={{ fontFamily: "var(--font-serif)" }}
      >
        <textPath href={`#${topArcId}`} startOffset="50%" textAnchor="middle">
          SOLVENATION
        </textPath>
      </text>

      {/* Bottom arc text */}
      <text
        fill="var(--color-text)"
        fontSize="17"
        letterSpacing="3.8"
        style={{ fontFamily: "var(--font-serif)" }}
      >
        <textPath
          href={`#${bottomArcId}`}
          startOffset="50%"
          textAnchor="middle"
        >
          FIXED &amp; PROVEN
        </textPath>
      </text>

      {/* Centre neem leaf using the exact logo geometry */}
      <g transform="translate(115, 114) scale(0.46) translate(-340, -110)">
        <LeafPaths />
      </g>

      {/* Proven checkmark tick */}
      <path
        d="M 141 146 L 151 156 L 170 135"
        stroke="var(--color-primary)"
        strokeWidth="5.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

export function Logo({
  variant = "lockup",
  theme = "auto",
  size,
  showTagline = true,
  className = "",
}: LogoProps) {
  const themeAttr = theme === "auto" ? undefined : theme;

  if (variant === "mark") {
    return (
      <span
        data-theme={themeAttr}
        className={`inline-flex items-center justify-center ${className}`}
      >
        <LogoMark size={size ?? 96} />
      </span>
    );
  }

  if (variant === "stamp") {
    return (
      <span
        data-theme={themeAttr}
        className={`inline-flex items-center justify-center ${className}`}
      >
        <LogoStamp size={size ?? 160} />
      </span>
    );
  }

  // Lockup variant
  const markSize = size ?? 148;

  return (
    <div
      data-theme={themeAttr}
      className={`inline-flex flex-col items-center select-none ${className}`}
    >
      <LogoMark size={markSize} />
      <div className="mt-4 font-serif text-5xl sm:text-6xl font-normal leading-none tracking-tight">
        <span className="text-text">Sol</span>
        <span className="text-primary">venation</span>
      </div>
      {showTagline && (
        <div className="mt-3.5 flex items-center gap-3.5">
          <span
            aria-hidden="true"
            className="h-px w-8 sm:w-10 bg-border"
          />
          <span className="font-sans text-xs sm:text-[13px] font-medium uppercase tracking-[0.26em] text-primary">
            SPOT IT. FIX IT. PROVE IT.
          </span>
          <span
            aria-hidden="true"
            className="h-px w-8 sm:w-10 bg-border"
          />
        </div>
      )}
    </div>
  );
}
