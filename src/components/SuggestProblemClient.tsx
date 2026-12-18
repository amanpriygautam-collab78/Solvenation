"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getTopicStickerClass } from "@/lib/format";
import { isSeriousTopic, type Topic } from "@/types";
import { useAppState } from "./AppStateProvider";
import { Buddy } from "./Buddy";
import { TopicTag } from "./TopicTag";

export const SUGGESTIONS_STORAGE_KEY = "solvenation_demo_suggestions";

export interface SuggestedProblemItem {
  id: string;
  title: string;
  city: string;
  topic: Topic;
  sourceUrl?: string;
  photoName?: string;
  note?: string;
  submittedAt: string;
  status: "Queued for admin";
}

const ALL_TOPICS: Topic[] = [
  "Health",
  "Farming",
  "Education",
  "Small business",
  "City services",
  "Safety and transparency",
];

export function SuggestProblemClient() {
  const { showToast } = useAppState();

  const [title, setTitle] = useState("");
  const [city, setCity] = useState("");
  const [topic, setTopic] = useState<Topic>("City services");
  const [sourceUrl, setSourceUrl] = useState("");
  const [photoName, setPhotoName] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [submittedItem, setSubmittedItem] =
    useState<SuggestedProblemItem | null>(null);
  const [recentSuggestions, setRecentSuggestions] = useState<
    SuggestedProblemItem[]
  >([]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SUGGESTIONS_STORAGE_KEY);
      if (raw) {
        setRecentSuggestions(JSON.parse(raw) as SuggestedProblemItem[]);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const validate = (): boolean => {
    const next: Record<string, string> = {};
    if (title.trim().length < 10) {
      next.title =
        "Describe the problem in one clear sentence (at least 10 characters).";
    }
    if (!city.trim()) {
      next.city = "Please enter the city or town.";
    }
    if (!sourceUrl.trim() && !photoName) {
      next.evidence =
        "Add a public link (news, tender, complaint, job post) or attach a photo.";
    } else if (sourceUrl.trim()) {
      try {
        const parsed = new URL(sourceUrl.trim());
        if (!parsed.protocol.startsWith("http")) {
          next.evidence = "Start the link with https:// or http://.";
        }
      } catch {
        next.evidence =
          "Please enter a valid link (for example: https://example.com/news).";
      }
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    const item: SuggestedProblemItem = {
      id: `sug-${Date.now()}`,
      title: title.trim(),
      city: city.trim(),
      topic,
      sourceUrl: sourceUrl.trim() || undefined,
      photoName: photoName || undefined,
      note: note.trim() || undefined,
      submittedAt: new Date().toISOString().slice(0, 10),
      status: "Queued for admin",
    };

    const updated = [item, ...recentSuggestions];
    setRecentSuggestions(updated);
    try {
      window.localStorage.setItem(
        SUGGESTIONS_STORAGE_KEY,
        JSON.stringify(updated),
      );
    } catch {
      // Ignore storage access errors
    }

    setSubmittedItem(item);
    setTitle("");
    setCity("");
    setSourceUrl("");
    setPhotoName("");
    setNote("");
    showToast("Submitted! Your suggestion is now in the admin queue (demo).");
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-12">
      <div className="max-w-2xl">
        <span className="inline-flex rounded-full border border-border bg-sunken px-3 py-1 text-xs font-semibold text-text-2">
          Community notice board &middot; Software-fixable problems only
        </span>
        <h1 className="mt-3 font-serif text-4xl font-normal tracking-tight text-text sm:text-5xl">
          Suggest a local problem
        </h1>
        <p className="mt-2 text-base leading-relaxed text-text-2">
          Spotted an everyday issue in your city that a website, app, WhatsApp
          bot, or simple automation could fix? Share it with a source link or
          photo.
        </p>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1.25fr_0.75fr] lg:items-start">
        {/* Form or Confirmation */}
        <section className="rounded-[16px] border border-border bg-surface p-6 sm:p-8">
          {submittedItem ? (
            <div className="flex flex-col items-center py-6 text-center">
              {!isSeriousTopic(submittedItem.topic) && (
                <Buddy mood="cheer" size={120} />
              )}
              <span className="mt-3 rounded-full bg-primary-tint px-3 py-1 text-xs font-bold text-primary">
                Sent to the admin queue (demo)
              </span>
              <h2 className="mt-3 font-serif text-2xl font-normal text-text sm:text-3xl">
                Thanks for spotting this.
              </h2>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-text-2">
                &ldquo;{submittedItem.title}&rdquo; ({submittedItem.city}) is
                now in the admin review queue so a local checker can confirm it.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setSubmittedItem(null)}
                  className="btn-chunky rounded-full border border-primary-hover bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary cursor-pointer"
                >
                  Suggest another problem
                </button>
                <Link
                  href="/problems"
                  className="rounded-full border border-border bg-bg px-5 py-2.5 text-sm font-semibold text-text hover:bg-sunken"
                >
                  Back to problems
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-5">
              <div>
                <label
                  htmlFor="sug-title"
                  className="block text-sm font-semibold text-text"
                >
                  What is the problem?
                </label>
                <input
                  id="sug-title"
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setErrors((p) => ({ ...p, title: "" }));
                  }}
                  placeholder="e.g. City bus timings change on holidays with no alert"
                  aria-invalid={Boolean(errors.title)}
                  className="mt-1.5 w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-base text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
                />
                <p className="mt-1 text-xs text-text-2">
                  Focus on problems software can fix (not roads, bridges, or
                  physical builds).
                </p>
                {errors.title && (
                  <p role="alert" className="mt-1 text-xs font-semibold text-money">
                    {errors.title}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="sug-city"
                  className="block text-sm font-semibold text-text"
                >
                  City or town
                </label>
                <input
                  id="sug-city"
                  type="text"
                  value={city}
                  onChange={(e) => {
                    setCity(e.target.value);
                    setErrors((p) => ({ ...p, city: "" }));
                  }}
                  placeholder="e.g. Pune, Nagpur, Balasore"
                  aria-invalid={Boolean(errors.city)}
                  className="mt-1.5 w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-base text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
                />
                <p className="mt-1 text-xs text-text-2">
                  Helps route this to a local checker in the same area.
                </p>
                {errors.city && (
                  <p role="alert" className="mt-1 text-xs font-semibold text-money">
                    {errors.city}
                  </p>
                )}
              </div>

              {/* Topic selector */}
              <div>
                <span className="block text-sm font-semibold text-text">
                  Topic
                </span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {ALL_TOPICS.map((t) => {
                    const active = topic === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTopic(t)}
                        aria-pressed={active}
                        className={[
                          "rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer",
                          getTopicStickerClass(t),
                          active
                            ? "ring-2 ring-text ring-offset-2 ring-offset-surface"
                            : "opacity-80 hover:opacity-100",
                        ].join(" ")}
                      >
                        {t}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-xs text-text-2">
                  Pick the closest topic — admins can adjust it later if needed.
                </p>
              </div>

              {/* Link or photo */}
              <div className="space-y-3 rounded-xl border border-border bg-bg p-4">
                <div>
                  <label
                    htmlFor="sug-link"
                    className="block text-sm font-semibold text-text"
                  >
                    Source link (news, tender, complaint, or job post)
                  </label>
                  <input
                    id="sug-link"
                    type="url"
                    value={sourceUrl}
                    onChange={(e) => {
                      setSourceUrl(e.target.value);
                      setErrors((p) => ({ ...p, evidence: "" }));
                    }}
                    placeholder="https://example.com/local-news-article"
                    className="mt-1.5 w-full rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <span className="text-xs font-semibold text-text-2">
                    Or attach a photo (demo)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoName("notice-board-photo.jpg");
                        setErrors((p) => ({ ...p, evidence: "" }));
                      }}
                      className="text-xs font-semibold text-primary underline underline-offset-4 cursor-pointer"
                    >
                      Attach sample photo
                    </button>
                    <label className="inline-flex items-center rounded-full border border-border bg-surface px-3 py-1 text-xs font-semibold text-text hover:bg-sunken cursor-pointer">
                      <span>Choose file</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            setPhotoName(file.name);
                            setErrors((p) => ({ ...p, evidence: "" }));
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>

                {photoName && (
                  <p className="text-xs font-semibold text-primary">
                    Attached: {photoName}{" "}
                    <button
                      type="button"
                      onClick={() => setPhotoName("")}
                      className="ml-1 underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </p>
                )}

                {errors.evidence && (
                  <p role="alert" className="text-xs font-semibold text-money">
                    {errors.evidence}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="sug-note"
                  className="block text-sm font-semibold text-text"
                >
                  Short extra note (optional)
                </label>
                <textarea
                  id="sug-note"
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Who faces this most, or what simple tool could help?"
                  className="mt-1.5 w-full rounded-xl border border-border bg-bg px-3.5 py-2 text-sm text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
                />
                <p className="mt-1 text-xs text-text-2">
                  Never include private phone numbers or personal details.
                </p>
              </div>

              <button
                type="submit"
                className="btn-chunky w-full rounded-full border border-primary-hover bg-primary px-6 py-3 text-base font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
              >
                Send to the board
              </button>
            </form>
          )}
        </section>

        {/* Right column: Plain "What happens next" in 3 steps + Recent queued items */}
        <aside className="space-y-6">
          <section className="rounded-[16px] border border-border bg-surface p-6">
            <h2 className="font-serif text-2xl font-normal text-text">
              What happens next
            </h2>
            <ol className="mt-4 space-y-4">
              {[
                {
                  step: "1",
                  title: "A local checker confirms it",
                  body: "Someone in the same city reviews your link or photo to make sure the problem is real and software can help.",
                },
                {
                  step: "2",
                  title: "It goes live on the board",
                  body: "Neighbours can mark \"Me too\", funders can chip in safely, and a clear 3-item checklist is agreed.",
                },
                {
                  step: "3",
                  title: "A local builder ships a fix",
                  body: "Payments release step by step only when work is approved, with the last 20–30% held for a 30-day live run.",
                },
              ].map((item) => (
                <li key={item.step} className="flex items-start gap-3">
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-tint text-xs font-bold text-primary">
                    {item.step}
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-text">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-text-2">
                      {item.body}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          {recentSuggestions.length > 0 && (
            <section className="rounded-[16px] border border-border bg-surface p-6">
              <p className="text-xs font-bold uppercase tracking-wider text-text-2">
                Your queued suggestions ({recentSuggestions.length})
              </p>
              <ul className="mt-3 space-y-2.5">
                {recentSuggestions.slice(0, 4).map((item) => (
                  <li
                    key={item.id}
                    className="rounded-xl border border-border bg-bg p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <TopicTag topic={item.topic} />
                      <span className="text-[11px] font-semibold text-text-2">
                        {item.city}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm font-medium text-text">
                      {item.title}
                    </p>
                    <p className="mt-1 text-[11px] font-semibold text-primary">
                      {item.status} &middot; {item.submittedAt}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
