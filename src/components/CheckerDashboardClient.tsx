"use client";

import Link from "next/link";
import { useState } from "react";
import type { Checker, Problem } from "@/types";
import { useAppState } from "./AppStateProvider";
import { StatusPill } from "./StatusPill";
import { TopicTag } from "./TopicTag";

type CheckerTab = "to-check" | "trial-month";

interface CheckRecord {
  decision: "real" | "inaccurate";
  whoAffected: string;
  whatTried: string;
  whoToTalk: string;
  photoName?: string;
}

interface TrialRecord {
  status: "used" | "needs_followup";
  note: string;
}

export function CheckerDashboardClient({
  checker,
  problems,
}: {
  checker: Checker;
  problems: Problem[];
}) {
  const { showToast } = useAppState();
  const [activeTab, setActiveTab] = useState<CheckerTab>("to-check");

  // Problems to check (Spotted or Many are facing this)
  const toCheckList = problems.filter(
    (p) => p.status === "Spotted" || p.status === "Many are facing this",
  );
  // Problems in their 30-day trial month (In progress)
  const trialList = problems.filter((p) => p.status === "In progress");

  const [selectedId, setSelectedId] = useState<string>(
    toCheckList[0]?.id ?? "",
  );
  const [checksCompleted, setChecksCompleted] = useState(
    checker.checksCompleted,
  );
  const [completedChecks, setCompletedChecks] = useState<
    Record<string, CheckRecord>
  >({});

  // Verify form state (calm)
  const [decision, setDecision] = useState<"real" | "inaccurate">("real");
  const [whoAffected, setWhoAffected] = useState("");
  const [whatTried, setWhatTried] = useState("");
  const [whoToTalk, setWhoToTalk] = useState("");
  const [photoName, setPhotoName] = useState("");
  const [formError, setFormError] = useState("");

  // Trial month form state
  const [trialRecords, setTrialRecords] = useState<Record<string, TrialRecord>>(
    {},
  );
  const [trialNotes, setTrialNotes] = useState<Record<string, string>>({});

  const selectedProblem =
    toCheckList.find((p) => p.id === selectedId) ?? toCheckList[0];

  const handleSelectProblem = (id: string) => {
    setSelectedId(id);
    setFormError("");
    const existing = completedChecks[id];
    if (existing) {
      setDecision(existing.decision);
      setWhoAffected(existing.whoAffected);
      setWhatTried(existing.whatTried);
      setWhoToTalk(existing.whoToTalk);
      setPhotoName(existing.photoName ?? "");
    } else {
      setDecision("real");
      setWhoAffected("");
      setWhatTried("");
      setWhoToTalk("");
      setPhotoName("");
    }
  };

  const handleVerifySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProblem) return;
    if (!whoAffected.trim() || !whatTried.trim() || !whoToTalk.trim()) {
      setFormError(
        "Please fill in who is affected, what has been tried, and who to talk to.",
      );
      return;
    }
    setFormError("");
    const alreadyChecked = Boolean(completedChecks[selectedProblem.id]);
    setCompletedChecks((prev) => ({
      ...prev,
      [selectedProblem.id]: {
        decision,
        whoAffected: whoAffected.trim(),
        whatTried: whatTried.trim(),
        whoToTalk: whoToTalk.trim(),
        photoName: photoName || undefined,
      },
    }));
    if (!alreadyChecked) {
      setChecksCompleted((c) => c + 1);
    }
    showToast(
      decision === "real"
        ? "Demo only — confirmed as a real local problem."
        : "Demo only — flagged as not accurate for admin review.",
    );
  };

  const handleTrialCheck = (
    problemId: string,
    status: "used" | "needs_followup",
  ) => {
    const note = trialNotes[problemId]?.trim() || "Checked on the ground.";
    setTrialRecords((prev) => ({ ...prev, [problemId]: { status, note } }));
    setChecksCompleted((c) => c + 1);
    showToast(
      status === "used"
        ? "Demo only — 30-day usage check confirmed."
        : "Demo only — follow-up note sent to builder and funder.",
    );
  };

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 sm:py-12">
      {/* Calm Header + Accuracy & Sharp Eye badge */}
      <header className="rounded-[16px] border border-border bg-surface p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-sunken px-3 py-0.5 text-xs font-semibold text-text-2">
                Local checker workspace
              </span>
              {checker.badges.map((badge) => (
                <span
                  key={badge}
                  className="inline-flex items-center gap-1 rounded-full bg-sticker-marigold px-3 py-0.5 text-xs font-bold text-on-sticker"
                >
                  <span>✓</span>
                  <span>{badge}</span>
                </span>
              ))}
            </div>
            <h1 className="mt-3 font-serif text-3xl font-normal tracking-tight text-text sm:text-4xl">
              {checker.name} &middot; {checker.city}
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-text-2">
              {checker.roleNote} Nobody can check or approve their own work.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-border bg-bg px-4 py-3 text-center">
              <p className="font-serif text-2xl text-primary">
                {checker.accuracyPercent}%
              </p>
              <p className="text-xs font-medium text-text-2">Check accuracy</p>
            </div>
            <div className="rounded-xl border border-border bg-bg px-4 py-3 text-center">
              <p className="font-serif text-2xl text-text">{checksCompleted}</p>
              <p className="text-xs font-medium text-text-2">
                Checks completed
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Local checker queues"
        className="flex flex-wrap gap-2 border-b border-border pb-3"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "to-check"}
          onClick={() => setActiveTab("to-check")}
          className={[
            "rounded-full border px-4 py-2 text-sm font-semibold cursor-pointer",
            activeTab === "to-check"
              ? "border-primary bg-primary text-on-primary"
              : "border-border bg-surface text-text-2 hover:text-text",
          ].join(" ")}
        >
          To check ({toCheckList.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "trial-month"}
          onClick={() => setActiveTab("trial-month")}
          className={[
            "rounded-full border px-4 py-2 text-sm font-semibold cursor-pointer",
            activeTab === "trial-month"
              ? "border-primary bg-primary text-on-primary"
              : "border-border bg-surface text-text-2 hover:text-text",
          ].join(" ")}
        >
          Is it being used? ({trialList.length})
        </button>
      </div>

      {/* ===================================================================
          TAB 1: TO CHECK LIST + CALM VERIFY FORM
         =================================================================== */}
      {activeTab === "to-check" && (
        <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
          {/* List of problems to check */}
          <div className="space-y-3">
            {toCheckList.map((problem) => {
              const isSelected = selectedProblem?.id === problem.id;
              const record = completedChecks[problem.id];

              return (
                <button
                  key={problem.id}
                  type="button"
                  onClick={() => handleSelectProblem(problem.id)}
                  className={[
                    "flex w-full flex-col rounded-[16px] border p-4 text-left transition-colors cursor-pointer",
                    isSelected
                      ? "border-primary bg-primary-tint"
                      : "border-border bg-surface hover:bg-sunken",
                  ].join(" ")}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <TopicTag topic={problem.topic} />
                    <span className="text-xs font-semibold text-text-2">
                      {problem.city}, {problem.state}
                    </span>
                  </div>
                  <p className="mt-2 font-serif text-lg font-normal text-text">
                    {problem.title}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-text-2">
                    <StatusPill status={problem.status} />
                    {record ? (
                      <span className="font-semibold text-primary">
                        {record.decision === "real"
                          ? "Checked: Real"
                          : "Checked: Not accurate"}
                      </span>
                    ) : (
                      <span>{problem.sources.length} sources to verify</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Calm verify form */}
          {selectedProblem && (
            <section className="rounded-[16px] border border-border bg-surface p-6 sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-text-2">
                    Ground check &middot; {selectedProblem.city}
                  </p>
                  <h2 className="mt-1 font-serif text-2xl font-normal text-text">
                    {selectedProblem.title}
                  </h2>
                </div>
                <Link
                  href={`/problems/${selectedProblem.id}`}
                  className="text-xs font-semibold text-primary underline underline-offset-4"
                >
                  View full listing
                </Link>
              </div>

              <p className="mt-4 text-sm leading-relaxed text-text-2">
                {selectedProblem.summary}
              </p>

              <form
                onSubmit={handleVerifySubmit}
                noValidate
                className="mt-5 space-y-4"
              >
                {/* Decision */}
                <div>
                  <span className="block text-sm font-semibold text-text">
                    Your verdict
                  </span>
                  <div className="mt-2 grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setDecision("real")}
                      aria-pressed={decision === "real"}
                      className={[
                        "rounded-xl border px-4 py-2.5 text-sm font-semibold cursor-pointer",
                        decision === "real"
                          ? "border-primary bg-primary text-on-primary"
                          : "border-border bg-bg text-text hover:bg-sunken",
                      ].join(" ")}
                    >
                      Yes, this is real
                    </button>
                    <button
                      type="button"
                      onClick={() => setDecision("inaccurate")}
                      aria-pressed={decision === "inaccurate"}
                      className={[
                        "rounded-xl border px-4 py-2.5 text-sm font-semibold cursor-pointer",
                        decision === "inaccurate"
                          ? "border-money bg-money-tint text-money"
                          : "border-border bg-bg text-text hover:bg-sunken",
                      ].join(" ")}
                    >
                      Not accurate
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="check-who"
                    className="block text-sm font-semibold text-text"
                  >
                    Who is affected?
                  </label>
                  <input
                    id="check-who"
                    type="text"
                    value={whoAffected}
                    onChange={(e) => setWhoAffected(e.target.value)}
                    placeholder="e.g. Roughly 400 households in Ward 14 and nearby lanes"
                    className="mt-1.5 w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-sm text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="check-tried"
                    className="block text-sm font-semibold text-text"
                  >
                    What has been tried already?
                  </label>
                  <input
                    id="check-tried"
                    type="text"
                    value={whatTried}
                    onChange={(e) => setWhatTried(e.target.value)}
                    placeholder="e.g. Residents submitted paper letters last month; no tracking number given"
                    className="mt-1.5 w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-sm text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="check-contact"
                    className="block text-sm font-semibold text-text"
                  >
                    Who to talk to (office or community group)
                  </label>
                  <input
                    id="check-contact"
                    type="text"
                    value={whoToTalk}
                    onChange={(e) => setWhoToTalk(e.target.value)}
                    placeholder="e.g. Ward sanitary office or local residents' committee"
                    className="mt-1.5 w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-sm text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
                  />
                </div>

                {/* Photo upload (fake) */}
                <div className="rounded-xl border border-dashed border-border-strong bg-bg p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-text">
                        Field photo (demo upload)
                      </p>
                      <p className="text-xs text-text-2">
                        Optional photo of a notice board, queue, or location.
                        Faces and licence plates are never required.
                      </p>
                    </div>
                    <label className="inline-flex items-center rounded-full border border-border bg-surface px-3.5 py-1.5 text-xs font-semibold text-text hover:bg-sunken cursor-pointer">
                      <span>Choose photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) setPhotoName(file.name);
                        }}
                      />
                    </label>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPhotoName("sample-ward-notice.jpg")}
                      className="text-xs font-semibold text-primary underline underline-offset-4 cursor-pointer"
                    >
                      Attach sample photo
                    </button>
                    {photoName && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-tint px-3 py-0.5 text-xs font-semibold text-primary">
                        <span>{photoName}</span>
                        <button
                          type="button"
                          onClick={() => setPhotoName("")}
                          aria-label="Remove attached photo"
                          className="cursor-pointer"
                        >
                          &times;
                        </button>
                      </span>
                    )}
                  </div>
                </div>

                {formError && (
                  <p role="alert" className="text-xs font-semibold text-money">
                    {formError}
                  </p>
                )}

                <button
                  type="submit"
                  className="btn-chunky w-full rounded-full border border-primary-hover bg-primary px-5 py-3 text-sm font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
                >
                  Save ground check (demo)
                </button>
              </form>
            </section>
          )}
        </div>
      )}

      {/* ===================================================================
          TAB 2: "IS IT BEING USED?" (30-day trial month)
         =================================================================== */}
      {activeTab === "trial-month" && (
        <section className="grid gap-5 md:grid-cols-2">
          {trialList.map((problem) => {
            const record = trialRecords[problem.id];
            return (
              <article
                key={problem.id}
                className="flex flex-col rounded-[16px] border border-border bg-surface p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <TopicTag topic={problem.topic} />
                  <span className="rounded-full bg-primary-tint px-3 py-0.5 text-xs font-bold text-primary">
                    Trial month: Day 19 of 30
                  </span>
                </div>

                <h2 className="mt-3 font-serif text-2xl font-normal text-text">
                  {problem.title}
                </h2>
                <p className="mt-1 text-sm text-text-2">
                  {problem.city} &middot; {problem.oneLineIdea}
                </p>

                <div className="mt-4 rounded-xl border border-border bg-bg p-3.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-text-2">
                    Checklist to confirm
                  </p>
                  <ul className="mt-2 space-y-1 text-xs text-text">
                    {problem.whatCountsAsFixed.map((item, i) => (
                      <li key={i}>
                        {i + 1}. {item}
                      </li>
                    ))}
                  </ul>
                </div>

                {record ? (
                  <div className="mt-4 rounded-xl border border-primary bg-primary-tint p-3.5 text-sm font-semibold text-primary">
                    {record.status === "used"
                      ? "Confirmed: Actively being used by residents (demo)."
                      : "Flagged: Needs follow-up before final release (demo)."}
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    <label className="block">
                      <span className="sr-only">Trial month observation</span>
                      <input
                        type="text"
                        value={trialNotes[problem.id] ?? ""}
                        onChange={(e) =>
                          setTrialNotes((prev) => ({
                            ...prev,
                            [problem.id]: e.target.value,
                          }))
                        }
                        placeholder="Short note from talking to local users..."
                        className="w-full rounded-xl border border-border bg-bg px-3.5 py-2 text-sm text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
                      />
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleTrialCheck(problem.id, "used")}
                        className="btn-chunky flex-1 rounded-full border border-primary-hover bg-primary px-4 py-2 text-xs font-semibold text-on-primary cursor-pointer"
                      >
                        Yes, it is being used
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleTrialCheck(problem.id, "needs_followup")
                        }
                        className="flex-1 rounded-full border border-money bg-bg px-4 py-2 text-xs font-semibold text-money hover:bg-money-tint cursor-pointer"
                      >
                        Needs follow-up
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
