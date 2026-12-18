"use client";

import { useState } from "react";
import type { InSiteMessage } from "@/types";
import { useAppState } from "./AppStateProvider";

interface InSiteMessagesProps {
  problemId: string;
  initialMessages: InSiteMessage[];
  viewerRole: "Funder" | "Builder";
  builderName: string;
  funderName: string;
}

export function InSiteMessages({
  problemId,
  initialMessages,
  viewerRole,
  builderName,
  funderName,
}: InSiteMessagesProps) {
  const { showToast } = useAppState();
  const [messages, setMessages] = useState<InSiteMessage[]>(initialMessages);
  const [draft, setDraft] = useState("");

  // Dual-consent contact sharing: unlocks ONLY when BOTH sides tap Agree
  const [funderAgreed, setFunderAgreed] = useState(false);
  const [builderAgreed, setBuilderAgreed] = useState(false);

  const bothAgreed = funderAgreed && builderAgreed;

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    const now = new Date();
    const sentAt = `${now.toISOString().slice(0, 10)} ${now.toTimeString().slice(0, 5)}`;
    setMessages((prev) => [
      ...prev,
      {
        id: `msg-${Date.now()}`,
        problemId,
        senderRole: viewerRole,
        senderName: viewerRole === "Funder" ? funderName : builderName,
        body: draft.trim(),
        sentAt,
      },
    ]);
    setDraft("");
    showToast("Message sent on Solvenation (demo).");
  };

  return (
    <section className="rounded-[16px] border border-border bg-surface p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div>
          <h2 className="font-serif text-2xl font-normal text-text">
            In-site messages
          </h2>
          <p className="mt-1 text-xs text-text-2">
            Messages happen on Solvenation. Contact details stay private unless
            both sides agree.
          </p>
        </div>
        <span className="rounded-full bg-sunken px-3 py-1 text-xs font-semibold text-text-2">
          {builderName} &harr; {funderName}
        </span>
      </div>

      {/* Message thread */}
      <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
        {messages.length === 0 ? (
          <p className="rounded-xl border border-border bg-bg p-4 text-sm text-text-2">
            No messages yet. Say hello to agree on Step 1&rsquo;s small paid
            prototype.
          </p>
        ) : (
          messages.map((msg) => {
            const isViewer = msg.senderRole === viewerRole;
            return (
              <div
                key={msg.id}
                className={[
                  "rounded-xl border p-3.5 text-sm",
                  isViewer
                    ? "ml-6 border-primary bg-primary-tint"
                    : "mr-6 border-border bg-bg",
                ].join(" ")}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-text">
                    {msg.senderName} ({msg.senderRole})
                  </span>
                  <span className="text-text-2">{msg.sentAt}</span>
                </div>
                <p className="mt-1.5 leading-relaxed text-text">{msg.body}</p>
              </div>
            );
          })
        )}
      </div>

      {/* Composer */}
      <form onSubmit={handleSend} className="flex items-center gap-2">
        <label className="flex-1">
          <span className="sr-only">Write a message</span>
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={`Reply as ${viewerRole}...`}
            className="w-full rounded-full border border-border bg-bg px-4 py-2 text-sm text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
          />
        </label>
        <button
          type="submit"
          className="btn-chunky rounded-full border border-primary-hover bg-primary px-5 py-2 text-sm font-semibold text-on-primary cursor-pointer"
        >
          Send
        </button>
      </form>

      {/* Dual-consent Share contact details */}
      <div className="rounded-xl border border-border bg-bg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-text">
              Share contact details
            </p>
            <p className="text-xs text-text-2">
              Real contacts unlock only when both Funder and Builder tap Agree.
            </p>
          </div>
          <span
            className={[
              "rounded-full px-2.5 py-0.5 text-xs font-bold",
              bothAgreed
                ? "bg-primary text-on-primary"
                : "bg-sunken text-text-2",
            ].join(" ")}
          >
            {bothAgreed ? "Both agreed" : "Private"}
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setFunderAgreed((prev) => !prev);
              showToast(
                !funderAgreed
                  ? "Funder agreed to share contact details (demo)."
                  : "Funder consent withdrawn.",
              );
            }}
            aria-pressed={funderAgreed}
            className={[
              "rounded-full border px-3.5 py-1.5 text-xs font-semibold cursor-pointer",
              funderAgreed
                ? "border-primary bg-primary-tint text-primary"
                : "border-border bg-surface text-text-2 hover:text-text",
            ].join(" ")}
          >
            {funderAgreed ? "✓ Funder agreed" : "Funder: Agree to share"}
          </button>

          <button
            type="button"
            onClick={() => {
              setBuilderAgreed((prev) => !prev);
              showToast(
                !builderAgreed
                  ? "Builder agreed to share contact details (demo)."
                  : "Builder consent withdrawn.",
              );
            }}
            aria-pressed={builderAgreed}
            className={[
              "rounded-full border px-3.5 py-1.5 text-xs font-semibold cursor-pointer",
              builderAgreed
                ? "border-primary bg-primary-tint text-primary"
                : "border-border bg-surface text-text-2 hover:text-text",
            ].join(" ")}
          >
            {builderAgreed ? "✓ Builder agreed" : "Builder: Agree to share"}
          </button>
        </div>

        {bothAgreed && (
          <div className="rounded-lg border border-primary bg-surface p-3 text-xs text-text space-y-1">
            <p className="font-semibold text-primary">
              Contact details unlocked (demo — both sides agreed):
            </p>
            <p>
              <strong>{funderName}:</strong> funder.demo@example.com
            </p>
            <p>
              <strong>{builderName}:</strong> builder.demo@example.com
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
