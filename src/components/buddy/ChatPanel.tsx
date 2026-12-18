"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { askBuddy } from "@/lib/api";
import { getBuddyGreeting } from "@/lib/buddyScript";
import { playBuddyPop } from "@/lib/buddySound";
import type { BuddyAction, BuddyContext } from "@/types";
import { useAppState } from "@/components/AppStateProvider";
import { BuddyFace } from "./BuddyFace";

interface ChatMessage {
  id: string;
  from: "buddy" | "user";
  text: string;
  chips?: string[];
  actions?: BuddyAction[];
}

interface ChatPanelProps {
  open: boolean;
  onClose: () => void;
  context: BuddyContext;
  calm: boolean;
  onChatStateChange: (state: "closed" | "open" | "thinking" | "talking") => void;
  onRectChange?: (rect: DOMRect | null) => void;
}

export function ChatPanel({
  open,
  onClose,
  context,
  calm,
  onChatStateChange,
  onRectChange,
}: ChatPanelProps) {
  const router = useRouter();
  const { buddySettings } = useAppState();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const g = getBuddyGreeting(context);
    return [{ id: "greet-0", from: "buddy", text: g.text, chips: g.chips }];
  });
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);

  // Refresh greeting when role or problem changes and chat is fresh
  useEffect(() => {
    setMessages((prev) => {
      if (prev.length > 1) return prev;
      const g = getBuddyGreeting(context);
      return [{ id: "greet-0", from: "buddy", text: g.text, chips: g.chips }];
    });
  }, [context.role, context.problemId, context]);

  // Report bounding rect to BuddyPhysics so Buddy bounces off the open chat panel
  useEffect(() => {
    if (!open) {
      onRectChange?.(null);
      onChatStateChange("closed");
      return;
    }

    onChatStateChange("open");
    const reportRect = () => {
      if (panelRef.current) {
        onRectChange?.(panelRef.current.getBoundingClientRect());
      }
    };

    reportRect();
    const ro = new ResizeObserver(reportRect);
    if (panelRef.current) ro.observe(panelRef.current);
    window.addEventListener("resize", reportRect);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", reportRect);
      onRectChange?.(null);
    };
  }, [open, onRectChange, onChatStateChange]);

  // Focus input & trap focus + Escape closes while open
  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === "Tab" && panelRef.current) {
        const focusables = panelRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, thinking]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || thinking) return;

    setInput("");
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, from: "user", text: trimmed },
    ]);
    setThinking(true);
    onChatStateChange("thinking");

    try {
      const reply = await askBuddy(trimmed, context);
      if (buddySettings.sound && !calm) {
        playBuddyPop();
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `b-${Date.now()}`,
          from: "buddy",
          text: reply.text,
          chips: reply.chips,
          actions: reply.actions,
        },
      ]);
      onChatStateChange("talking");
      window.setTimeout(() => {
        onChatStateChange("open");
      }, 1200);
    } finally {
      setThinking(false);
    }
  };

  const handleClear = () => {
    const g = getBuddyGreeting(context);
    setMessages([{ id: `greet-${Date.now()}`, from: "buddy", text: g.text, chips: g.chips }]);
  };

  if (!open) return null;

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-label="Chat with Buddy"
      className="no-print fixed right-0 bottom-0 left-0 z-50 flex max-h-[82dvh] flex-col rounded-t-[16px] border border-border-strong bg-surface sm:right-5 sm:bottom-24 sm:left-auto sm:w-[360px] sm:rounded-[16px]"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-border bg-bg px-4 py-3 sm:rounded-t-[16px]">
        <div className="flex items-center gap-2.5">
          <BuddyFace
            expression={thinking ? "thinking" : "happy"}
            calm={calm}
            size={34}
          />
          <div>
            <div className="flex items-center gap-2">
              <p className="font-serif text-lg leading-none text-text">Buddy</p>
              <span className="rounded-full bg-sticker-marigold px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-on-sticker">
                Demo helper
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-text-2">
              {calm ? "Calm mode on this page" : `Helping as ${context.role}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleClear}
            className="rounded-full border border-border bg-surface px-2.5 py-1 text-[11px] font-semibold text-text-2 hover:text-text cursor-pointer"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Buddy chat"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface text-text-2 hover:text-text cursor-pointer"
          >
            &times;
          </button>
        </div>
      </div>

      {/* Transcript (aria-live polite for screen readers) */}
      <div
        aria-live="polite"
        className="flex-1 space-y-3 overflow-y-auto px-4 py-4"
      >
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={[
              "flex flex-col gap-2",
              msg.from === "user" ? "items-end" : "items-start",
            ].join(" ")}
          >
            <div
              className={[
                "max-w-[88%] rounded-2xl border px-3.5 py-2.5 text-sm leading-relaxed",
                msg.from === "user"
                  ? "border-primary bg-primary text-on-primary"
                  : "border-border bg-bg text-text",
              ].join(" ")}
            >
              {msg.text}
            </div>

            {msg.actions && msg.actions.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {msg.actions.map((act) => (
                  <button
                    key={act.href + act.label}
                    type="button"
                    onClick={() => {
                      router.push(act.href);
                      onClose();
                    }}
                    className="btn-chunky rounded-full border border-primary-hover bg-primary px-3.5 py-1 text-xs font-semibold text-on-primary cursor-pointer"
                  >
                    {act.label} &rarr;
                  </button>
                ))}
              </div>
            )}

            {msg.chips && msg.chips.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {msg.chips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => sendMessage(chip)}
                    className="rounded-full border border-border bg-sunken px-3 py-1 text-xs font-semibold text-text hover:border-border-strong hover:bg-primary-tint hover:text-primary cursor-pointer"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}

        {thinking && (
          <p className="text-xs font-medium text-text-2">Buddy is thinking...</p>
        )}
        <div ref={listEndRef} />
      </div>

      {/* Input form */}
      <div className="border-t border-border bg-bg px-4 py-3 sm:rounded-b-[16px]">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="flex items-center gap-2"
        >
          <label className="flex-1">
            <span className="sr-only">Ask Buddy a question</span>
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask Buddy anything..."
              className="w-full rounded-full border border-border bg-surface px-3.5 py-2 text-sm text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
            />
          </label>
          <button
            type="submit"
            disabled={thinking || !input.trim()}
            className="btn-chunky rounded-full border border-primary-hover bg-primary px-4 py-2 text-sm font-semibold text-on-primary disabled:opacity-50 cursor-pointer"
          >
            Send
          </button>
        </form>
        <p className="mt-2 text-center text-[11px] text-text-2">
          Buddy is a demo helper and can make mistakes.
        </p>
      </div>
    </div>
  );
}
