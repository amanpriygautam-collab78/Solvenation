"use client";

import { useEffect, useRef } from "react";
import { useAppState } from "@/components/AppStateProvider";

interface BuddyMenuProps {
  open: boolean;
  onClose: () => void;
  onNudge: () => void;
  onReset: () => void;
  physicsAllowed: boolean;
}

export function BuddyMenu({
  open,
  onClose,
  onNudge,
  onReset,
  physicsAllowed,
}: BuddyMenuProps) {
  const { buddySettings, updateBuddySettings, showToast } = useAppState();
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const firstBtn = menuRef.current?.querySelector("button");
    firstBtn?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Buddy options"
      className="w-48 rounded-2xl border border-border-strong bg-surface p-1.5 text-left text-sm"
    >
      {physicsAllowed && buddySettings.physics && (
        <>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onNudge();
              onClose();
            }}
            className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold text-text hover:bg-sunken cursor-pointer"
          >
            <span>Nudge Buddy</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onReset();
              onClose();
            }}
            className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold text-text hover:bg-sunken cursor-pointer"
          >
            <span>Reset position</span>
          </button>
        </>
      )}

      {physicsAllowed && (
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            const next = !buddySettings.physics;
            updateBuddySettings({ physics: next });
            showToast(next ? "Buddy physics turned on." : "Buddy physics turned off.");
            onClose();
          }}
          className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold text-text hover:bg-sunken cursor-pointer"
        >
          <span>
            {buddySettings.physics ? "Turn physics off" : "Turn physics on"}
          </span>
        </button>
      )}

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          const next = !buddySettings.sound;
          updateBuddySettings({ sound: next });
          showToast(next ? "Buddy sounds turned on." : "Buddy sounds turned off.");
          onClose();
        }}
        className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold text-text hover:bg-sunken cursor-pointer"
      >
        <span>{buddySettings.sound ? "Sound: On" : "Sound: Off"}</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          updateBuddySettings({ hidden: true });
          showToast("Buddy hidden. Bring Buddy back anytime in the footer or Settings.");
          onClose();
        }}
        className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold text-money hover:bg-money-tint cursor-pointer"
      >
        <span>Hide Buddy</span>
      </button>
    </div>
  );
}
