"use client";

import type { CSSProperties } from "react";

const PIECES = [
  { color: "bg-sticker-marigold", dx: "-72px", dy: "-48px", rot: "-95deg", shape: "rounded-sm h-2.5 w-2.5" },
  { color: "bg-sticker-lime", dx: "-44px", dy: "-76px", rot: "70deg", shape: "rounded-full h-2.5 w-2.5" },
  { color: "bg-sticker-sky", dx: "-14px", dy: "-84px", rot: "-120deg", shape: "rounded-sm h-2 w-3.5" },
  { color: "bg-sticker-peach", dx: "18px", dy: "-80px", rot: "110deg", shape: "rounded-full h-2.5 w-2.5" },
  { color: "bg-sticker-lavender", dx: "48px", dy: "-70px", rot: "-80deg", shape: "rounded-sm h-2.5 w-2.5" },
  { color: "bg-sticker-marigold", dx: "74px", dy: "-42px", rot: "140deg", shape: "rounded-sm h-2 w-3.5" },
  { color: "bg-sticker-lime", dx: "-58px", dy: "-22px", rot: "60deg", shape: "rounded-full h-2 w-2" },
  { color: "bg-sticker-sky", dx: "60px", dy: "-18px", rot: "-75deg", shape: "rounded-sm h-2.5 w-2.5" },
];

export function ConfettiBurst({ active }: { active: boolean }) {
  if (!active) return null;

  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible motion-reduce:hidden"
    >
      {PIECES.map((piece, idx) => (
        <span
          key={idx}
          style={
            {
              "--dx": piece.dx,
              "--dy": piece.dy,
              "--rot": piece.rot,
            } as CSSProperties
          }
          className={[
            "animate-confetti-piece absolute",
            piece.color,
            piece.shape,
          ].join(" ")}
        />
      ))}
    </span>
  );
}
