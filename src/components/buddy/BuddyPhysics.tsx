"use client";

import Matter from "matter-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAppState } from "@/components/AppStateProvider";
import {
  BUDDY_THRESHOLDS,
  evaluateBuddyExpression,
} from "@/lib/buddyBrain";
import {
  playBuddyBoing,
  playBuddyGiggle,
  playBuddyPop,
} from "@/lib/buddySound";
import type { BuddyExpression } from "@/types";
import { BuddyFace } from "./BuddyFace";
import { BuddyMenu } from "./BuddyMenu";

export const GRAVITY_Y = 1.0;
const FIXED_STEP_MS = 1000 / 60;
const WALL_THICKNESS = 200;
const COLLIDE_WITH_HEADER = false;
const MAX_THROW_SPEED = 28;
const BUDDY_SIZE = 84;
const HALF_SIZE = BUDDY_SIZE / 2;

export interface BuddyPhysicsProps {
  chatOpen: boolean;
  chatState: "closed" | "open" | "thinking" | "talking";
  chatRect: DOMRect | null;
  onToggleChat: () => void;
  /** Optional dev-sandbox overrides (/dev/buddy) */
  gravityY?: number;
  restitution?: number;
  frictionAir?: number;
  forcedExpression?: BuddyExpression | null;
  onCollision?: (impulse: number) => void;
}

interface PointerSample {
  x: number;
  y: number;
  t: number;
}

export function BuddyPhysics({
  chatOpen,
  chatState,
  chatRect,
  onToggleChat,
  gravityY = GRAVITY_Y,
  restitution = 0.45,
  frictionAir = 0.012,
  forcedExpression = null,
  onCollision,
}: BuddyPhysicsProps) {
  const { buddySettings } = useAppState();
  const [expression, setExpression] = useState<BuddyExpression>("happy");
  const [menuOpen, setMenuOpen] = useState(false);
  const [gaze, setGaze] = useState({ x: 0, y: 0 });

  // DOM & Matter refs (zero per-frame React state updates)
  const buddyNodeRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<Matter.Engine | null>(null);
  const bodyRef = useRef<Matter.Body | null>(null);
  const wallsRef = useRef<Matter.Body[]>([]);
  const chatColliderRef = useRef<Matter.Body | null>(null);
  const constraintRef = useRef<Matter.Constraint | null>(null);
  const rafRef = useRef<number | null>(null);
  const wakeRef = useRef<() => void>(() => {});

  // Mutable brain refs
  const exprRef = useRef<BuddyExpression>("happy");
  const chatStateRef = useRef(chatState);
  const soundEnabledRef = useRef(buddySettings.sound);
  const onCollisionRef = useRef(onCollision);
  const isDraggingRef = useRef(false);
  const pointerDownPosRef = useRef<{ x: number; y: number; t: number } | null>(
    null,
  );
  const pointerSamplesRef = useRef<PointerSample[]>([]);
  const lastCollisionTimeRef = useRef(0);
  const lastCollisionImpulseRef = useRef(0);
  const recentHitTimestampsRef = useRef<number[]>([]);
  const lastInteractionTimeRef = useRef(Date.now());
  const loadTimeRef = useRef(Date.now());
  const thrownUntilRef = useRef(0);
  const landedUntilRef = useRef(0);
  const squashRef = useRef({ until: 0, sx: 1, sy: 1 });
  const recoveringUntilRef = useRef(0);
  const recoveredUntilRef = useRef(0);
  const tickledUntilRef = useRef(0);
  const hoverTimesRef = useRef<number[]>([]);
  const tapTimesRef = useRef<number[]>([]);
  const pointerPosRef = useRef({ x: 0, y: 0 });

  chatStateRef.current = chatState;
  soundEnabledRef.current = buddySettings.sound;
  onCollisionRef.current = onCollision;

  const commitExpression = useCallback((next: BuddyExpression) => {
    if (exprRef.current !== next) {
      exprRef.current = next;
      setExpression(next);
    }
  }, []);

  const getViewport = () => {
    const vv = window.visualViewport;
    return {
      width: vv ? vv.width : window.innerWidth,
      height: vv ? vv.height : window.innerHeight,
      offsetLeft: vv ? vv.offsetLeft : 0,
      offsetTop: vv ? vv.offsetTop : 0,
    };
  };

  // Build Matter.js world once on mount
  useEffect(() => {
    const engine = Matter.Engine.create({
      enableSleeping: true,
    });
    engine.gravity.x = 0;
    engine.gravity.y = gravityY;
    engineRef.current = engine;

    const vp = getViewport();
    const startX = vp.offsetLeft + vp.width - 76;
    const startY = vp.offsetTop + vp.height - 64;

    // Convex leaf polygon (~10 vertices) + short stem rectangle = compound body
    const leafVertices = [
      { x: 0, y: -32 },
      { x: 14, y: -22 },
      { x: 22, y: -8 },
      { x: 23, y: 8 },
      { x: 16, y: 22 },
      { x: 0, y: 31 },
      { x: -16, y: 22 },
      { x: -23, y: 8 },
      { x: -22, y: -8 },
      { x: -14, y: -22 },
    ];
    const leafPart = Matter.Bodies.fromVertices(
      startX,
      startY,
      [leafVertices],
      { label: "buddy-leaf" },
    );
    const stemPart = Matter.Bodies.rectangle(startX, startY + 33, 7, 14, {
      label: "buddy-stem",
    });

    const buddyBody = Matter.Body.create({
      parts: [leafPart, stemPart],
      restitution,
      friction: 0.3,
      frictionAir,
      density: 0.0014,
      sleepThreshold: 45,
      label: "buddy",
    });
    bodyRef.current = buddyBody;

    const createWalls = () => {
      const { width, height, offsetLeft, offsetTop } = getViewport();
      const t = WALL_THICKNESS;
      const topOffset = COLLIDE_WITH_HEADER ? 64 : 0;

      const floor = Matter.Bodies.rectangle(
        offsetLeft + width / 2,
        offsetTop + height + t / 2,
        width + t * 2,
        t,
        { isStatic: true, label: "wall-floor" },
      );
      const ceiling = Matter.Bodies.rectangle(
        offsetLeft + width / 2,
        offsetTop + topOffset - t / 2,
        width + t * 2,
        t,
        { isStatic: true, label: "wall-ceiling" },
      );
      const left = Matter.Bodies.rectangle(
        offsetLeft - t / 2,
        offsetTop + height / 2,
        t,
        height + t * 2,
        { isStatic: true, label: "wall-left" },
      );
      const right = Matter.Bodies.rectangle(
        offsetLeft + width + t / 2,
        offsetTop + height / 2,
        t,
        height + t * 2,
        { isStatic: true, label: "wall-right" },
      );
      return [floor, ceiling, left, right];
    };

    const walls = createWalls();
    wallsRef.current = walls;
    Matter.Composite.add(engine.world, [...walls, buddyBody]);

    // Collision listener for bumps, hard bashes, landing squash, and >6 hits recovery
    Matter.Events.on(engine, "collisionStart", (event) => {
      const now = Date.now();
      for (const pair of event.pairs) {
        const isBuddy =
          pair.bodyA.parent === buddyBody || pair.bodyB.parent === buddyBody;
        if (!isBuddy) continue;

        const other =
          pair.bodyA.parent === buddyBody ? pair.bodyB : pair.bodyA;
        const vel = buddyBody.velocity;
        const impulse = Math.hypot(vel.x, vel.y);

        if (impulse < 1.2) continue;

        onCollisionRef.current?.(impulse);

        // Ignore impacts during 3-second recovery
        if (now < recoveringUntilRef.current) continue;

        lastCollisionTimeRef.current = now;
        lastCollisionImpulseRef.current = impulse;
        lastInteractionTimeRef.current = now;

        // Track hits in last 10 seconds
        recentHitTimestampsRef.current = [
          ...recentHitTimestampsRef.current.filter((t) => now - t < 10000),
          now,
        ];

        if (
          recentHitTimestampsRef.current.length >
          BUDDY_THRESHOLDS.MANY_HITS_COUNT
        ) {
          recoveringUntilRef.current = now + BUDDY_THRESHOLDS.RECOVERY_DURATION_MS;
          recoveredUntilRef.current =
            recoveringUntilRef.current + 1200;
          recentHitTimestampsRef.current = [];
          Matter.Body.setVelocity(buddyBody, { x: 0, y: 0 });
          Matter.Body.setAngularVelocity(buddyBody, 0);
          commitExpression("recovering");
          continue;
        }

        // Landing on floor after a fall -> squash & stretch (1.08 x 0.92 for 120ms, impulse-scaled)
        if (other.label === "wall-floor" && impulse >= 3.2) {
          const factor = Math.min(1, impulse / 12);
          squashRef.current = {
            until: now + 120,
            sx: 1 + 0.08 * factor,
            sy: 1 - 0.08 * factor,
          };
          landedUntilRef.current = now + 520;
        }

        if (soundEnabledRef.current && impulse >= BUDDY_THRESHOLDS.LIGHT_BUMP_IMPULSE) {
          playBuddyBoing(Math.min(1.4, impulse / 8));
        }
      }
    });

    // Single requestAnimationFrame loop with fixed 1/60s timestep
    let lastFrameTime = performance.now();
    let accumulator = 0;

    const writeTransform = () => {
      const node = buddyNodeRef.current;
      if (!node) return;
      const now = Date.now();
      const { x, y } = buddyBody.position;
      const angle = buddyBody.angle;
      const isSquashing = now < squashRef.current.until;
      const sx = isSquashing ? squashRef.current.sx : 1;
      const sy = isSquashing ? squashRef.current.sy : 1;

      node.style.transform = `translate3d(${(x - HALF_SIZE).toFixed(2)}px, ${(y - HALF_SIZE).toFixed(2)}px, 0) rotate(${angle.toFixed(4)}rad) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
    };

    const stepLoop = (nowPerf: number) => {
      rafRef.current = null;
      if (document.hidden) return;

      const dt = Math.min(50, nowPerf - lastFrameTime);
      lastFrameTime = nowPerf;
      accumulator += dt;

      const nowMs = Date.now();
      const isRecovering = nowMs < recoveringUntilRef.current;

      while (accumulator >= FIXED_STEP_MS) {
        // Gentle upright corrective torque when resting at low speed so Buddy does not stay upside down
        if (!isDraggingRef.current && !isRecovering) {
          const speed = Math.hypot(buddyBody.velocity.x, buddyBody.velocity.y);
          const angleNorm = Math.atan2(
            Math.sin(buddyBody.angle),
            Math.cos(buddyBody.angle),
          );
          if (speed < 1.8 && Math.abs(angleNorm) > 0.08) {
            Matter.Body.setAngularVelocity(
              buddyBody,
              buddyBody.angularVelocity * 0.85 - angleNorm * 0.09,
            );
          }
        }
        Matter.Engine.update(engine, FIXED_STEP_MS);
        accumulator -= FIXED_STEP_MS;
      }

      writeTransform();

      // Evaluate expression state machine (only triggers React setState if expression changes)
      const currentVp = getViewport();
      const heightAboveFloor = Math.max(
        0,
        currentVp.offsetTop + currentVp.height - (buddyBody.position.y + HALF_SIZE),
      );
      const speed = Math.hypot(buddyBody.velocity.x, buddyBody.velocity.y);
      const ptrDist = Math.hypot(
        pointerPosRef.current.x - buddyBody.position.x,
        pointerPosRef.current.y - buddyBody.position.y,
      );

      const nextExpr = evaluateBuddyExpression({
        isDragging: isDraggingRef.current,
        speed,
        angularSpeed: buddyBody.angularVelocity,
        heightAboveFloor,
        viewportHeight: currentVp.height,
        lastCollisionImpulse: lastCollisionImpulseRef.current,
        msSinceLastCollision: nowMs - lastCollisionTimeRef.current,
        collisionsInLast10s: recentHitTimestampsRef.current.filter(
          (t) => nowMs - t < 10000,
        ).length,
        timeSinceLastInteractionMs: nowMs - lastInteractionTimeRef.current,
        pointerDistance: ptrDist,
        chatState: chatStateRef.current,
        justLoaded: nowMs - loadTimeRef.current < 1600,
        justThrown: nowMs < thrownUntilRef.current,
        justLanded: nowMs < landedUntilRef.current,
        isTickled: nowMs < tickledUntilRef.current,
        isRecovering,
        justRecovered:
          !isRecovering && nowMs < recoveredUntilRef.current,
      });
      commitExpression(nextExpr);

      // Pause loop when Buddy is asleep and not recovering/animating
      const needsKeepAlive =
        !buddyBody.isSleeping ||
        isDraggingRef.current ||
        isRecovering ||
        nowMs < squashRef.current.until ||
        nowMs < landedUntilRef.current ||
        nowMs < tickledUntilRef.current;

      if (needsKeepAlive) {
        rafRef.current = requestAnimationFrame(stepLoop);
      }
    };

    const wake = () => {
      if (document.hidden) return;
      Matter.Sleeping.set(buddyBody, false);
      if (rafRef.current === null) {
        lastFrameTime = performance.now();
        accumulator = 0;
        rafRef.current = requestAnimationFrame(stepLoop);
      }
    };
    wakeRef.current = wake;

    writeTransform();
    wake();

    // Update walls on resize & mobile visualViewport changes
    const handleResize = () => {
      const prevWalls = wallsRef.current;
      Matter.Composite.remove(engine.world, prevWalls);
      const nextWalls = createWalls();
      wallsRef.current = nextWalls;
      Matter.Composite.add(engine.world, nextWalls);

      // Keep Buddy inside viewport bounds
      const nextVp = getViewport();
      const clampedX = Math.min(
        nextVp.offsetLeft + nextVp.width - HALF_SIZE,
        Math.max(nextVp.offsetLeft + HALF_SIZE, buddyBody.position.x),
      );
      const clampedY = Math.min(
        nextVp.offsetTop + nextVp.height - HALF_SIZE,
        Math.max(nextVp.offsetTop + HALF_SIZE, buddyBody.position.y),
      );
      Matter.Body.setPosition(buddyBody, { x: clampedX, y: clampedY });
      wake();
    };

    const handleVisibility = () => {
      if (document.hidden) {
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
      } else {
        wake();
      }
    };

    // Subtle cursor gaze tracking (throttled via window pointermove)
    let lastGazeUpdate = 0;
    const handleGlobalMove = (e: PointerEvent) => {
      pointerPosRef.current = { x: e.clientX, y: e.clientY };
      const now = performance.now();
      if (now - lastGazeUpdate < 90 || exprRef.current !== "idle") return;
      lastGazeUpdate = now;
      const dx = e.clientX - buddyBody.position.x;
      const dy = e.clientY - buddyBody.position.y;
      setGaze({
        x: Math.max(-1, Math.min(1, dx / 220)),
        y: Math.max(-1, Math.min(1, dy / 220)),
      });
    };

    // Periodic sleepy check when asleep
    const sleepyTimer = window.setInterval(() => {
      const nowMs = Date.now();
      if (
        !document.hidden &&
        nowMs - lastInteractionTimeRef.current >=
          BUDDY_THRESHOLDS.SLEEPY_IDLE_MS &&
        chatStateRef.current === "closed"
      ) {
        commitExpression("sleepy");
      }
    }, 5000);

    window.addEventListener("resize", handleResize);
    window.visualViewport?.addEventListener("resize", handleResize);
    window.visualViewport?.addEventListener("scroll", handleResize);
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("pointermove", handleGlobalMove, { passive: true });

    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      window.clearInterval(sleepyTimer);
      window.removeEventListener("resize", handleResize);
      window.visualViewport?.removeEventListener("resize", handleResize);
      window.visualViewport?.removeEventListener("scroll", handleResize);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pointermove", handleGlobalMove);
      Matter.World.clear(engine.world, false);
      Matter.Engine.clear(engine);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync live tuning overrides (/dev/buddy sliders)
  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.gravity.y = gravityY;
    }
    if (bodyRef.current) {
      bodyRef.current.restitution = restitution;
      bodyRef.current.frictionAir = frictionAir;
      for (const part of bodyRef.current.parts) {
        part.restitution = restitution;
      }
    }
    wakeRef.current();
  }, [gravityY, restitution, frictionAir]);

  // Wake Buddy when chat state changes
  useEffect(() => {
    lastInteractionTimeRef.current = Date.now();
    wakeRef.current();
  }, [chatState, chatOpen]);

  // Sync static Matter collider for the open chat panel
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;

    if (chatColliderRef.current) {
      Matter.Composite.remove(engine.world, chatColliderRef.current);
      chatColliderRef.current = null;
    }

    if (chatRect && chatRect.width > 0 && chatRect.height > 0) {
      const box = Matter.Bodies.rectangle(
        chatRect.left + chatRect.width / 2,
        chatRect.top + chatRect.height / 2,
        chatRect.width,
        chatRect.height,
        { isStatic: true, label: "chat-panel" },
      );
      chatColliderRef.current = box;
      Matter.Composite.add(engine.world, box);
      wakeRef.current();
    }
  }, [chatRect]);

  // Menu actions: Nudge & Reset position
  const handleNudge = useCallback(() => {
    const body = bodyRef.current;
    if (!body) return;
    lastInteractionTimeRef.current = Date.now();
    Matter.Sleeping.set(body, false);
    Matter.Body.setVelocity(body, {
      x: (Math.random() > 0.5 ? 1 : -1) * 9,
      y: -13,
    });
    Matter.Body.setAngularVelocity(body, (Math.random() - 0.5) * 0.2);
    thrownUntilRef.current = Date.now() + 700;
    if (buddySettings.sound) playBuddyBoing(0.9);
    wakeRef.current();
  }, [buddySettings.sound]);

  const handleReset = useCallback(() => {
    const body = bodyRef.current;
    if (!body) return;
    const vp = getViewport();
    lastInteractionTimeRef.current = Date.now();
    Matter.Sleeping.set(body, false);
    Matter.Body.setPosition(body, {
      x: vp.offsetLeft + vp.width - 76,
      y: vp.offsetTop + vp.height - 64,
    });
    Matter.Body.setVelocity(body, { x: 0, y: 0 });
    Matter.Body.setAngle(body, 0);
    Matter.Body.setAngularVelocity(body, 0);
    commitExpression("happy");
    wakeRef.current();
  }, [commitExpression]);

  // Pointer events (grab with Matter.Constraint, swing, throw, or click <6px & <250ms)
  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const engine = engineRef.current;
    const body = bodyRef.current;
    if (!engine || !body) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    const now = Date.now();
    lastInteractionTimeRef.current = now;
    pointerDownPosRef.current = { x: e.clientX, y: e.clientY, t: now };
    pointerSamplesRef.current = [{ x: e.clientX, y: e.clientY, t: now }];
    isDraggingRef.current = true;

    // Attach spring constraint at the exact touched point on Buddy
    const dx = e.clientX - body.position.x;
    const dy = e.clientY - body.position.y;
    const cos = Math.cos(-body.angle);
    const sin = Math.sin(-body.angle);
    const localPoint = {
      x: dx * cos - dy * sin,
      y: dx * sin + dy * cos,
    };

    const constraint = Matter.Constraint.create({
      pointA: { x: e.clientX, y: e.clientY },
      bodyB: body,
      pointB: localPoint,
      stiffness: 0.2,
      damping: 0.1,
      length: 0,
    });
    constraintRef.current = constraint;
    Matter.Composite.add(engine.world, constraint);
    wakeRef.current();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!isDraggingRef.current || !constraintRef.current) return;
    const now = Date.now();
    constraintRef.current.pointA = { x: e.clientX, y: e.clientY };
    pointerSamplesRef.current.push({ x: e.clientX, y: e.clientY, t: now });
    // Keep only last 80ms of samples for throw velocity
    pointerSamplesRef.current = pointerSamplesRef.current.filter(
      (s) => now - s.t <= 80,
    );
    wakeRef.current();
  };

  const releasePointer = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;

    const engine = engineRef.current;
    const body = bodyRef.current;
    if (engine && constraintRef.current) {
      Matter.Composite.remove(engine.world, constraintRef.current);
      constraintRef.current = null;
    }

    const now = Date.now();
    const down = pointerDownPosRef.current;
    pointerDownPosRef.current = null;

    if (down) {
      const dist = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      const elapsed = now - down.t;

      // Click (<6px movement and <250ms) -> toggle chat
      if (dist < 6 && elapsed < 250) {
        tapTimesRef.current = [
          ...tapTimesRef.current.filter((t) => now - t < 900),
          now,
        ];
        if (tapTimesRef.current.length >= 3) {
          tickledUntilRef.current = now + 900;
          if (buddySettings.sound) playBuddyGiggle();
        } else if (buddySettings.sound) {
          playBuddyPop();
        }
        onToggleChat();
        wakeRef.current();
        return;
      }
    }

    // Apply throw velocity from last 80ms of pointer movement (capped)
    if (body && pointerSamplesRef.current.length >= 2) {
      const first = pointerSamplesRef.current[0];
      const last =
        pointerSamplesRef.current[pointerSamplesRef.current.length - 1];
      const dt = Math.max(16, last.t - first.t);
      let vx = ((last.x - first.x) / dt) * 16;
      let vy = ((last.y - first.y) / dt) * 16;
      const speed = Math.hypot(vx, vy);
      if (speed > MAX_THROW_SPEED) {
        const scale = MAX_THROW_SPEED / speed;
        vx *= scale;
        vy *= scale;
      }
      Matter.Body.setVelocity(body, { x: vx, y: vy });
      if (speed >= BUDDY_THRESHOLDS.THROW_SPEED) {
        thrownUntilRef.current = now + 900;
      }
    }

    wakeRef.current();
  };

  // Rapid hover tickle detection
  const handlePointerEnter = () => {
    const now = Date.now();
    hoverTimesRef.current = [
      ...hoverTimesRef.current.filter((t) => now - t < 1500),
      now,
    ];
    if (hoverTimesRef.current.length >= 3) {
      tickledUntilRef.current = now + 900;
      if (buddySettings.sound) playBuddyGiggle();
      wakeRef.current();
    }
  };

  const displayedExpression = forcedExpression ?? expression;

  return (
    <div
      ref={buddyNodeRef}
      className="no-print fixed top-0 left-0 z-40 will-change-transform"
      style={{ width: BUDDY_SIZE, height: BUDDY_SIZE }}
    >
      <div className="relative h-full w-full">
        {/* Main draggable + keyboard-focusable Buddy button */}
        <button
          type="button"
          data-cursor="grab"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={releasePointer}
          onPointerCancel={releasePointer}
          onPointerEnter={handlePointerEnter}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onToggleChat();
            }
          }}
          style={{ touchAction: "none" }}
          aria-label={
            chatOpen
              ? "Close Buddy chat (drag to play with Buddy)"
              : "Open Buddy help chat (drag to play with Buddy)"
          }
          className="flex h-full w-full items-center justify-center rounded-full cursor-grab active:cursor-grabbing"
        >
          <BuddyFace
            expression={displayedExpression}
            gazeX={gaze.x}
            gazeY={gaze.y}
            size={BUDDY_SIZE}
          />
        </button>

        {/* Small keyboard-reachable menu trigger */}
        <button
          type="button"
          aria-label="Buddy options menu"
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpen((prev) => !prev);
          }}
          className="absolute -top-1 -right-1 inline-flex h-6 w-6 items-center justify-center rounded-full border border-border-strong bg-surface text-xs font-bold text-text-2 hover:text-text cursor-pointer"
        >
          &vellip;
        </button>

        {menuOpen && (
          <div className="absolute right-0 bottom-full mb-2 z-50">
            <BuddyMenu
              open={menuOpen}
              onClose={() => setMenuOpen(false)}
              onNudge={handleNudge}
              onReset={handleReset}
              physicsAllowed
            />
          </div>
        )}
      </div>
    </div>
  );
}
