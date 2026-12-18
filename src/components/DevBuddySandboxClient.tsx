"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { ALL_BUDDY_EXPRESSIONS } from "@/lib/buddyBrain";
import type { BuddyExpression } from "@/types";
import { BuddyFace } from "./buddy/BuddyFace";
import { GRAVITY_Y } from "./buddy/BuddyPhysics";
import { ChatPanel } from "./buddy/ChatPanel";
import { useAppState } from "./AppStateProvider";

const LazyBuddyPhysics = dynamic(
  () => import("./buddy/BuddyPhysics").then((m) => m.BuddyPhysics),
  { ssr: false },
);

export function DevBuddySandboxClient() {
  const { role } = useAppState();
  const [gravityY, setGravityY] = useState(GRAVITY_Y);
  const [restitution, setRestitution] = useState(0.45);
  const [frictionAir, setFrictionAir] = useState(0.012);
  const [forcedExpression, setForcedExpression] =
    useState<BuddyExpression | null>(null);
  const [collisions, setCollisions] = useState(0);
  const [lastImpulse, setLastImpulse] = useState(0);

  const [chatOpen, setChatOpen] = useState(false);
  const [chatState, setChatState] = useState<
    "closed" | "open" | "thinking" | "talking"
  >("closed");
  const [chatRect, setChatRect] = useState<DOMRect | null>(null);

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex rounded-full bg-sticker-marigold px-3 py-0.5 text-xs font-bold uppercase tracking-wider text-on-sticker">
            Dev only &middot; Hidden in production
          </span>
          <h1 className="mt-3 font-serif text-4xl font-normal tracking-tight text-text">
            Buddy Physics &amp; Expressions Sandbox
          </h1>
          <p className="mt-1 text-sm text-text-2">
            Grab, swing, throw, or tickle Buddy anywhere on the screen. Tune
            Matter.js parameters or test all 15 expressions below.
          </p>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface px-5 py-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-text-2">
              Collisions
            </p>
            <p className="font-serif text-3xl text-primary">{collisions}</p>
          </div>
          <div className="border-l border-border pl-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-text-2">
              Last impulse
            </p>
            <p className="font-serif text-3xl text-text">
              {lastImpulse.toFixed(1)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setCollisions(0);
              setLastImpulse(0);
            }}
            className="ml-2 rounded-full border border-border bg-bg px-3 py-1 text-xs font-semibold text-text-2 hover:text-text cursor-pointer"
          >
            Reset
          </button>
        </div>
      </header>

      {/* Physics tuning sliders */}
      <section className="rounded-[16px] border border-border bg-surface p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-2xl font-normal text-text">
            Matter.js sliders
          </h2>
          <button
            type="button"
            onClick={() => {
              setGravityY(GRAVITY_Y);
              setRestitution(0.45);
              setFrictionAir(0.012);
            }}
            className="text-xs font-semibold text-primary underline underline-offset-4 cursor-pointer"
          >
            Reset defaults
          </button>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          <label className="block space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold text-text">Gravity (y)</span>
              <span className="font-mono text-xs text-text-2">
                {gravityY.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={2.5}
              step={0.05}
              value={gravityY}
              onChange={(e) => setGravityY(Number(e.target.value))}
              className="w-full accent-primary cursor-pointer"
            />
          </label>

          <label className="block space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold text-text">
                Bounce (restitution)
              </span>
              <span className="font-mono text-xs text-text-2">
                {restitution.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min={0.05}
              max={0.95}
              step={0.05}
              value={restitution}
              onChange={(e) => setRestitution(Number(e.target.value))}
              className="w-full accent-primary cursor-pointer"
            />
          </label>

          <label className="block space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold text-text">Air friction</span>
              <span className="font-mono text-xs text-text-2">
                {frictionAir.toFixed(3)}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={0.08}
              step={0.002}
              value={frictionAir}
              onChange={(e) => setFrictionAir(Number(e.target.value))}
              className="w-full accent-primary cursor-pointer"
            />
          </label>
        </div>
      </section>

      {/* Expression tester (one button per expression) */}
      <section className="rounded-[16px] border border-border bg-surface p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-2xl font-normal text-text">
              Test expressions ({ALL_BUDDY_EXPRESSIONS.length})
            </h2>
            <p className="text-xs text-text-2">
              Click any expression to lock Buddy to it, or switch back to Auto
              (driven by buddyBrain.ts).
            </p>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-border bg-bg px-3.5 py-2">
            <BuddyFace
              expression={forcedExpression ?? "idle"}
              size={48}
            />
            <span className="text-xs font-semibold text-text">
              Preview: {forcedExpression ?? "Auto (live)"}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setForcedExpression(null)}
            aria-pressed={forcedExpression === null}
            className={[
              "rounded-full border px-3.5 py-1.5 text-xs font-semibold cursor-pointer",
              forcedExpression === null
                ? "border-primary bg-primary text-on-primary"
                : "border-border bg-bg text-text hover:bg-sunken",
            ].join(" ")}
          >
            Auto (brain)
          </button>

          {ALL_BUDDY_EXPRESSIONS.map((expr) => {
            const active = forcedExpression === expr;
            return (
              <button
                key={expr}
                type="button"
                onClick={() => setForcedExpression(expr)}
                aria-pressed={active}
                className={[
                  "rounded-full border px-3.5 py-1.5 text-xs font-semibold cursor-pointer",
                  active
                    ? "border-primary bg-primary text-on-primary"
                    : "border-border bg-bg text-text hover:bg-sunken",
                ].join(" ")}
              >
                {expr}
              </button>
            );
          })}
        </div>
      </section>

      {/* Live Matter.js Buddy instance wired to the sliders */}
      <LazyBuddyPhysics
        chatOpen={chatOpen}
        chatState={chatState}
        chatRect={chatRect}
        onToggleChat={() => setChatOpen((prev) => !prev)}
        gravityY={gravityY}
        restitution={restitution}
        frictionAir={frictionAir}
        forcedExpression={forcedExpression}
        onCollision={(imp) => {
          setCollisions((c) => c + 1);
          setLastImpulse(imp);
        }}
      />

      <ChatPanel
        open={chatOpen}
        onClose={() => setChatOpen(false)}
        context={{ pathname: "/dev/buddy", role }}
        calm={false}
        onChatStateChange={setChatState}
        onRectChange={setChatRect}
      />
    </div>
  );
}
