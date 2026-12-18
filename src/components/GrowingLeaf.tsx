import type { BuilderLevel } from "@/types";
import { LOGO_GEOMETRY } from "./Logo";

export function getBuilderLevel(fixedCount: number): BuilderLevel {
  if (fixedCount >= 6) return "Grove";
  if (fixedCount >= 3) return "Tree";
  if (fixedCount >= 1) return "Sapling";
  return "Sprout";
}

const VEIN_COUNT_BY_LEVEL: Record<BuilderLevel, number> = {
  Sprout: 1,
  Sapling: 2,
  Tree: 4,
  Grove: 5,
};

export const LEVEL_DESCRIPTIONS: Record<BuilderLevel, string> = {
  Sprout: "0 confirmed fixes — just getting started",
  Sapling: "1+ confirmed fixes — taking root locally",
  Tree: "3+ confirmed fixes — trusted local builder",
  Grove: "6+ confirmed fixes — full leaf, pillar of the city",
};

/**
 * Profile neem leaf that grows veins with each Builder level:
 * Sprout (1 pair), Sapling (2 pairs), Tree (4 pairs), Grove (all 5 pairs + sun).
 */
export function GrowingLeaf({
  level,
  size = 96,
  className = "",
}: {
  level: BuilderLevel;
  size?: number;
  className?: string;
}) {
  const visiblePairs = VEIN_COUNT_BY_LEVEL[level];

  return (
    <svg
      width={size}
      height={size}
      viewBox={LOGO_GEOMETRY.viewBox}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={`Builder level: ${level}`}
      className={className}
    >
      {/* Subtle outer ring for Tree & Grove */}
      {(level === "Tree" || level === "Grove") && (
        <path
          d={LOGO_GEOMETRY.ring}
          stroke="var(--color-border-strong)"
          strokeWidth={1.5}
          strokeLinecap="round"
          fill="none"
        />
      )}

      {/* Sun appears at Grove level */}
      {level === "Grove" && (
        <circle
          cx={LOGO_GEOMETRY.sun.cx}
          cy={LOGO_GEOMETRY.sun.cy}
          r={LOGO_GEOMETRY.sun.r}
          fill="var(--color-sun)"
        />
      )}

      <g transform={LOGO_GEOMETRY.leafTransform}>
        <path
          d={LOGO_GEOMETRY.leafOutline}
          stroke="var(--color-primary)"
          strokeWidth={2.6}
          fill="var(--color-primary-tint)"
          strokeLinejoin="round"
        />
        <path
          d={LOGO_GEOMETRY.stem}
          stroke="var(--color-primary)"
          strokeWidth={2.6}
          strokeLinecap="round"
          fill="none"
        />

        {LOGO_GEOMETRY.veinPairs.slice(0, visiblePairs).map((pair) => (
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
    </svg>
  );
}
