import type { BuddyExpression } from "@/types";

export interface BuddyBrainInput {
  isDragging: boolean;
  speed: number;
  angularSpeed: number;
  heightAboveFloor: number;
  viewportHeight: number;
  lastCollisionImpulse: number;
  msSinceLastCollision: number;
  collisionsInLast10s: number;
  timeSinceLastInteractionMs: number;
  pointerDistance: number;
  chatState: "closed" | "open" | "thinking" | "talking";
  justLoaded: boolean;
  justThrown: boolean;
  justLanded: boolean;
  isTickled: boolean;
  isRecovering: boolean;
  justRecovered: boolean;
}

export const BUDDY_THRESHOLDS = {
  HARD_BASH_IMPULSE: 9.5,
  LIGHT_BUMP_IMPULSE: 2.8,
  THROW_SPEED: 11,
  FALL_HEIGHT_PX: 90,
  HIGH_LIFT_RATIO: 0.6,
  SHAKE_ANGULAR_SPEED: 0.24,
  MANY_HITS_COUNT: 6,
  RECOVERY_DURATION_MS: 3000,
  SLEEPY_IDLE_MS: 40000,
} as const;

export const ALL_BUDDY_EXPRESSIONS: BuddyExpression[] = [
  "idle",
  "happy",
  "grabbed",
  "nervous",
  "dizzy",
  "whee",
  "falling",
  "oof",
  "ouch",
  "recovering",
  "landed",
  "tickled",
  "sleepy",
  "thinking",
  "talking",
];

/**
 * Pure state machine deciding Buddy's expression from live physics + interaction inputs.
 * Designed to be called cleanly without forcing unnecessary React re-renders.
 */
export function evaluateBuddyExpression(input: BuddyBrainInput): BuddyExpression {
  // 1. Recovery ("Give me a sec...") overrides impacts for 3 seconds
  if (input.isRecovering) {
    return "recovering";
  }

  // 2. Chat thinking / talking takes priority when chat is active
  if (input.chatState === "thinking") {
    return "thinking";
  }
  if (input.chatState === "talking") {
    return "talking";
  }

  // 3. Many hits (> 6 in 10s) -> dizzy before recovery kicks in
  if (input.collisionsInLast10s > BUDDY_THRESHOLDS.MANY_HITS_COUNT) {
    return "dizzy";
  }

  // 4. Fresh collision reactions (within 350ms of impact)
  if (input.msSinceLastCollision < 350) {
    if (input.lastCollisionImpulse >= BUDDY_THRESHOLDS.HARD_BASH_IMPULSE) {
      return "ouch";
    }
    if (input.lastCollisionImpulse >= BUDDY_THRESHOLDS.LIGHT_BUMP_IMPULSE) {
      return "oof";
    }
  }

  // 5. While grabbed / held
  if (input.isDragging) {
    if (Math.abs(input.angularSpeed) >= BUDDY_THRESHOLDS.SHAKE_ANGULAR_SPEED) {
      return "dizzy";
    }
    const heightRatio =
      input.viewportHeight > 0
        ? input.heightAboveFloor / input.viewportHeight
        : 0;
    if (heightRatio >= BUDDY_THRESHOLDS.HIGH_LIFT_RATIO) {
      return "nervous";
    }
    return "grabbed";
  }

  // 6. Thrown / airborne
  if (input.justThrown && input.speed >= BUDDY_THRESHOLDS.THROW_SPEED) {
    return "whee";
  }
  if (
    input.heightAboveFloor > BUDDY_THRESHOLDS.FALL_HEIGHT_PX &&
    input.speed > 3.5
  ) {
    return "falling";
  }

  // 7. Landing squash & relieved smile
  if (input.justLanded || input.justRecovered) {
    return "landed";
  }

  // 8. Tickled (rapid hover or repeated quick taps)
  if (input.isTickled) {
    return "tickled";
  }

  // 9. Happy on load or when chat opens
  if (input.justLoaded || input.chatState === "open") {
    return "happy";
  }

  // 10. Sleepy after 40 seconds of no interaction
  if (input.timeSinceLastInteractionMs >= BUDDY_THRESHOLDS.SLEEPY_IDLE_MS) {
    return "sleepy";
  }

  return "idle";
}
