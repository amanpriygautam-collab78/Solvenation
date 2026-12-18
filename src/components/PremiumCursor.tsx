"use client";

import { useEffect, useRef } from "react";
import { useAppState } from "./AppStateProvider";

type CursorMode =
  | "default"
  | "interactive"
  | "card"
  | "source"
  | "grab"
  | "text"
  | "native";

const MAX_MAGNET_PX = 8;

function isFormControl(el: Element | null): boolean {
  if (!el) return false;
  if (el.closest("input, textarea, select, [contenteditable='true']")) {
    return true;
  }
  return false;
}

function detectMode(target: EventTarget | null): CursorMode {
  if (!(target instanceof Element)) return "default";
  if (isFormControl(target)) return "native";

  const explicit = target.closest<HTMLElement>("[data-cursor]");
  if (explicit) {
    const kind = explicit.dataset.cursor;
    if (kind === "grab") return "grab";
    if (kind === "source") return "source";
    if (kind === "card") return "card";
  }

  if (target.closest("a, button, [role='button'], summary, label")) {
    return "interactive";
  }

  if (target.closest("p, h1, h2, h3, h4, li, blockquote, span")) {
    return "text";
  }

  return "default";
}

export function PremiumCursor() {
  const { customCursorEnabled } = useAppState();

  const dotRef = useRef<HTMLDivElement | null>(null);
  const ringRef = useRef<HTMLDivElement | null>(null);
  const labelRef = useRef<HTMLSpanElement | null>(null);
  const rippleRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!customCursorEnabled) {
      document.documentElement.classList.remove("custom-cursor-active");
      return;
    }

    try {
      const finePointer = window.matchMedia("(pointer: fine) and (hover: hover)");
      if (!finePointer.matches) {
        document.documentElement.classList.remove("custom-cursor-active");
        return;
      }

      const reducedMotionQuery = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      );
      let reducedMotion = reducedMotionQuery.matches;

      const dot = dotRef.current;
      const ring = ringRef.current;
      const label = labelRef.current;
      const ripple = rippleRef.current;
      if (!dot || !ring || !label || !ripple) return;

      let active = false;
      let keyboardHidden = false;
      let mode: CursorMode = "default";
      let isDown = false;

      let targetX = -100;
      let targetY = -100;
      let ringX = -100;
      let ringY = -100;

      let magneticEl: HTMLElement | null = null;
      let rafId: number | null = null;

      const resetMagnet = () => {
        if (magneticEl) {
          magneticEl.style.transform = "";
          magneticEl = null;
        }
      };

      const applyVisualState = () => {
        const visible = active && !keyboardHidden && mode !== "native";
        document.documentElement.classList.toggle(
          "custom-cursor-active",
          visible,
        );

        dot.style.opacity = visible ? "1" : "0";
        ring.style.opacity = visible ? "1" : "0";

        if (!visible) return;

        // Reset mode classes on ring & dot
        const hasLabel = mode === "card" || mode === "source" || mode === "grab";
        label.textContent =
          mode === "card"
            ? "Read"
            : mode === "source"
              ? "Open"
              : mode === "grab"
                ? "Grab"
                : "";
        label.style.opacity = hasLabel ? "1" : "0";

        dot.dataset.mode = mode;
        ring.dataset.mode = mode;
        ring.dataset.pressed = isDown ? "1" : "0";
      };

      const step = () => {
        if (reducedMotion) {
          ringX = targetX;
          ringY = targetY;
        } else {
          const ease = 0.2;
          ringX += (targetX - ringX) * ease;
          ringY += (targetY - ringY) * ease;
        }

        const pressScale = isDown ? 0.84 : 1;
        dot.style.transform = `translate3d(${targetX}px, ${targetY}px, 0) translate(-50%, -50%) scale(${pressScale})`;
        ring.style.transform = `translate3d(${ringX}px, ${ringY}px, 0) translate(-50%, -50%) scale(${pressScale})`;

        if (
          Math.abs(targetX - ringX) > 0.15 ||
          Math.abs(targetY - ringY) > 0.15
        ) {
          rafId = requestAnimationFrame(step);
        } else {
          ringX = targetX;
          ringY = targetY;
          ring.style.transform = `translate3d(${ringX}px, ${ringY}px, 0) translate(-50%, -50%) scale(${pressScale})`;
          rafId = null;
        }
      };

      const kickLoop = () => {
        if (rafId === null) {
          rafId = requestAnimationFrame(step);
        }
      };

      const onPointerMove = (e: PointerEvent) => {
        if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;

        if (keyboardHidden) {
          keyboardHidden = false;
        }
        if (!active) {
          active = true;
          ringX = e.clientX;
          ringY = e.clientY;
        }

        targetX = e.clientX;
        targetY = e.clientY;

        const nextMode = detectMode(e.target);
        if (nextMode !== mode) {
          mode = nextMode;
        }

        // Magnetic pull on primary buttons (max 8px, disabled under reduced motion)
        const targetEl = e.target instanceof Element ? e.target : null;
        const magCandidate =
          !reducedMotion && targetEl
            ? targetEl.closest<HTMLElement>("[data-magnetic='true'], .btn-chunky")
            : null;

        if (magCandidate !== magneticEl) {
          resetMagnet();
          magneticEl = magCandidate;
        }
        if (magneticEl && !reducedMotion) {
          const rect = magneticEl.getBoundingClientRect();
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          const dx = Math.max(
            -MAX_MAGNET_PX,
            Math.min(MAX_MAGNET_PX, (e.clientX - cx) * 0.22),
          );
          const dy = Math.max(
            -MAX_MAGNET_PX,
            Math.min(MAX_MAGNET_PX, (e.clientY - cy) * 0.22),
          );
          magneticEl.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
        }

        applyVisualState();
        kickLoop();
      };

      const onPointerDown = (e: PointerEvent) => {
        if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
        isDown = true;
        applyVisualState();
        kickLoop();
      };

      const onPointerUp = (e: PointerEvent) => {
        if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
        isDown = false;
        applyVisualState();
        kickLoop();

        if (!reducedMotion && active && !keyboardHidden && mode !== "native") {
          ripple.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate(-50%, -50%)`;
          ripple.classList.remove("cursor-ripple-run");
          void ripple.offsetWidth;
          ripple.classList.add("cursor-ripple-run");
        }
      };

      const onPointerLeave = () => {
        active = false;
        resetMagnet();
        applyVisualState();
      };

      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Tab") {
          keyboardHidden = true;
          resetMagnet();
          applyVisualState();
        }
      };

      const onReducedChange = (e: MediaQueryListEvent) => {
        reducedMotion = e.matches;
        if (reducedMotion) resetMagnet();
      };

      window.addEventListener("pointermove", onPointerMove, { passive: true });
      window.addEventListener("pointerdown", onPointerDown, { passive: true });
      window.addEventListener("pointerup", onPointerUp, { passive: true });
      document.addEventListener("pointerleave", onPointerLeave);
      window.addEventListener("keydown", onKeyDown);
      reducedMotionQuery.addEventListener("change", onReducedChange);

      return () => {
        if (rafId !== null) cancelAnimationFrame(rafId);
        resetMagnet();
        document.documentElement.classList.remove("custom-cursor-active");
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerdown", onPointerDown);
        window.removeEventListener("pointerup", onPointerUp);
        document.removeEventListener("pointerleave", onPointerLeave);
        window.removeEventListener("keydown", onKeyDown);
        reducedMotionQuery.removeEventListener("change", onReducedChange);
      };
    } catch {
      // Safe fallback to native cursor if anything fails
      document.documentElement.classList.remove("custom-cursor-active");
    }
  }, [customCursorEnabled]);

  if (!customCursorEnabled) return null;

  return (
    <div
      aria-hidden="true"
      className="no-print pointer-events-none fixed inset-0 z-[9999] overflow-hidden"
    >
      {/* One soft click ripple ring */}
      <div
        ref={rippleRef}
        className="cursor-ripple pointer-events-none fixed top-0 left-0 h-10 w-10 rounded-full border border-primary opacity-0"
      />
      {/* Outer spring-lagged ring */}
      <div
        ref={ringRef}
        data-mode="default"
        className="premium-cursor-ring pointer-events-none fixed top-0 left-0 flex items-center justify-center rounded-full border-[1.5px] border-primary opacity-0 will-change-transform"
      >
        <span
          ref={labelRef}
          className="text-[11px] font-bold tracking-wide text-primary opacity-0 transition-opacity duration-150"
        />
      </div>
      {/* Instant inner dot */}
      <div
        ref={dotRef}
        data-mode="default"
        className="premium-cursor-dot pointer-events-none fixed top-0 left-0 rounded-full bg-text opacity-0 will-change-transform"
      />
    </div>
  );
}
