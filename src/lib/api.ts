// Single data access layer for Solvenation.
// Reads ONLY real data from data/live/problems.json at request time (no static cache).
// Never silently drops cards — tracks exact per-filter counts and dropped reasons.

import { unstable_noStore as noStore } from "next/cache";
import jobsSource from "../../jobs-source.json";
import { FEATURES } from "@/lib/features";
import { runBuddyScript } from "@/lib/buddyScript";
import type {
  AdminQueues,
  Badge,
  BuddyContext,
  BuddyReply,
  Builder,
  BuilderApplication,
  Checker,
  Job,
  JobAutomation,
  JobsData,
  JobTask,
  CityBoardEntry,
  Fixed,
  FixedByOthersRecord,
  Funder,
  InSiteMessage,
  Payment,
  Problem,
  ProblemFilters,
  ProblemStatus,
  SiteStats,
} from "@/types";

const ALLOWED_LIVE_STATUSES: ReadonlySet<ProblemStatus> = new Set([
  "Spotted",
  "Many are facing this",
  "Fixed by others",
  "Stale",
]);

export interface DroppedCardInfo {
  id: string;
  title: string;
  reason: string;
}

export interface LiveLoadDiagnostics {
  filePath: string;
  fileExists: boolean;
  fileSizeBytes: number;
  fileMtimeIso: string | null;
  rawCount: number;
  afterSchemaValidation: number;
  afterDateParsing: number;
  afterAllowedStatus: number;
  afterPausedAndLinkCheck: number;
  afterFreshnessCheck: number;
  visibleCount: number;
  hiddenCount: number;
  hiddenBreakdown: Record<string, number>;
  droppedCards: DroppedCardInfo[];
  rawFirstCard: unknown | null;
  normalizedFirstCard: Problem | null;
  summaryText: string;
}

function normalizeLiveProblem(raw: Problem): {
  problem: Problem;
  hadInvalidStatus: boolean;
} {
  let status: ProblemStatus = "Spotted";
  let hadInvalidStatus = false;

  if (raw.watchState === "fixed_by_others" || raw.status === "Fixed by others") {
    status = "Fixed by others";
  } else if (raw.watchState === "stale" || raw.status === "Stale") {
    status = "Stale";
  } else if (ALLOWED_LIVE_STATUSES.has(raw.status)) {
    status = raw.status;
  } else {
    hadInvalidStatus = true;
    status = "Spotted";
  }

  // Auto-classify 2+ independent publishers as "Many are facing this" if currently Spotted
  if (status === "Spotted" && Array.isArray(raw.sources)) {
    const distinctPublishers = new Set(
      raw.sources
        .map((s) => (s.outlet || s.publisher || "").trim().toLowerCase())
        .filter(Boolean),
    );
    if (distinctPublishers.size >= 2) {
      status = "Many are facing this";
    }
  }

  const normalizedHistory = Array.isArray(raw.statusHistory)
    ? raw.statusHistory.filter((ev) => ALLOWED_LIVE_STATUSES.has(ev.status))
    : [];

  return {
    hadInvalidStatus,
    problem: {
      ...raw,
      status,
      whoPays: FEATURES.fundingLive ? raw.whoPays : "Funder wanted",
      fundingAmount: FEATURES.fundingLive ? (raw.fundingAmount ?? 0) : 0,
      fundersCount: FEATURES.fundingLive ? (raw.fundersCount ?? 0) : 0,
      meTooCount: FEATURES.meTooLive ? (raw.meTooCount ?? 0) : 0,
      steps: Array.isArray(raw.steps) ? raw.steps : [],
      sources: Array.isArray(raw.sources)
        ? raw.sources.map((s) => ({
            ...s,
            publisher: s.outlet ?? s.publisher ?? "Public source",
          }))
        : [],
      approvedAt: raw.approvedAt ?? raw.createdAt,
      checkedAt: raw.checkedAt ?? raw.createdAt,
      statusHistory:
        normalizedHistory.length > 0
          ? normalizedHistory
          : [
              {
                id: `ev-${raw.id}-1`,
                status,
                date: raw.createdAt,
                note: "Spotted from public sources.",
              },
            ],
    },
  };
}

interface LiveLoadResult {
  problems: Problem[];
  lastUpdatedAt: string | null;
  diagnostics: LiveLoadDiagnostics;
}

function isValidIsoDate(val?: string | null): boolean {
  if (!val) return false;
  const d = new Date(val);
  return !Number.isNaN(d.getTime());
}

export async function loadLiveProblemsDetailed(options?: {
  demo?: boolean;
}): Promise<LiveLoadResult> {
  // Always read fresh from disk on every request (no Next.js static/build cache)
  noStore();

  const emptyDiag: LiveLoadDiagnostics = {
    filePath: "",
    fileExists: false,
    fileSizeBytes: 0,
    fileMtimeIso: null,
    rawCount: 0,
    afterSchemaValidation: 0,
    afterDateParsing: 0,
    afterAllowedStatus: 0,
    afterPausedAndLinkCheck: 0,
    afterFreshnessCheck: 0,
    visibleCount: 0,
    hiddenCount: 0,
    hiddenBreakdown: {},
    droppedCards: [],
    rawFirstCard: null,
    normalizedFirstCard: null,
    summaryText: "0 cards loaded",
  };

  if (typeof window !== "undefined") {
    return { problems: [], lastUpdatedAt: null, diagnostics: emptyDiag };
  }

  try {
    const fs = await import(/* webpackIgnore: true */ "node:fs/promises");
    const path = await import(/* webpackIgnore: true */ "node:path");

    const useDevFixtures =
      process.env.NODE_ENV !== "production" && Boolean(options?.demo);

    const targetFile = useDevFixtures
      ? path.join(process.cwd(), "dev-fixtures", "problems.json")
      : path.join(process.cwd(), "data", "live", "problems.json");

    emptyDiag.filePath = targetFile;

    const [raw, stat] = await Promise.all([
      fs.readFile(targetFile, "utf-8"),
      fs.stat(targetFile),
    ]);

    emptyDiag.fileExists = true;
    emptyDiag.fileSizeBytes = stat.size;
    emptyDiag.fileMtimeIso = stat.mtime.toISOString();

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return {
        problems: [],
        lastUpdatedAt: stat.mtime.toISOString(),
        diagnostics: {
          ...emptyDiag,
          summaryText: "0 cards loaded (problems.json is not a JSON array)",
        },
      };
    }

    emptyDiag.rawCount = parsed.length;
    emptyDiag.rawFirstCard = parsed[0] ?? null;

    const droppedCards: DroppedCardInfo[] = [];
    const breakdown: Record<string, number> = {};
    const addDrop = (id: string, title: string, bucket: string, reason: string) => {
      breakdown[bucket] = (breakdown[bucket] ?? 0) + 1;
      droppedCards.push({ id, title, reason });
    };

    // 1. Schema validation
    const schemaValid: Problem[] = [];
    for (const item of parsed) {
      if (
        !item ||
        typeof item !== "object" ||
        !item.id ||
        !item.title ||
        !item.summary ||
        !Array.isArray(item.sources)
      ) {
        addDrop(
          String(item?.id ?? "unknown"),
          String(item?.title ?? "Untitled"),
          "invalid schema",
          "Failed schema validation (missing id, title, summary, or sources)",
        );
        continue;
      }
      schemaValid.push(item as Problem);
    }
    emptyDiag.afterSchemaValidation = schemaValid.length;

    // 2. Date parsing
    const dateValid: Problem[] = [];
    for (const item of schemaValid) {
      const dateCandidate = item.publishedAt ?? item.approvedAt ?? item.createdAt;
      if (!isValidIsoDate(dateCandidate)) {
        addDrop(item.id, item.title, "invalid date", `Unparseable ISO date (${String(dateCandidate)})`);
        continue;
      }
      dateValid.push(item);
    }
    emptyDiag.afterDateParsing = dateValid.length;

    // 3. Allowed status normalization (keeps cards, counts if status had to be normalized)
    const normalizedList = dateValid.map((rawCard) => normalizeLiveProblem(rawCard));
    emptyDiag.afterAllowedStatus = normalizedList.length;

    // 4. Paused & linkOk check
    const activeList: Problem[] = [];
    for (const { problem } of normalizedList) {
      if (problem.pausedReason) {
        addDrop(
          problem.id,
          problem.title,
          "paused",
          `Paused (${problem.pausedReason})`,
        );
        continue;
      }
      if (
        problem.sources.length > 0 &&
        problem.sources.every((s) => s.linkOk === false)
      ) {
        addDrop(
          problem.id,
          problem.title,
          "dead link",
          "All source links failed HTTP 200 verification (linkOk=false)",
        );
        continue;
      }
      activeList.push(problem);
    }
    emptyDiag.afterPausedAndLinkCheck = activeList.length;

    // 5. Freshness / Stale status check
    const freshList: Problem[] = [];
    for (const problem of activeList) {
      if (problem.status === "Stale" || problem.watchState === "stale") {
        addDrop(problem.id, problem.title, "too old", "Marked Stale (>60 days)");
        continue;
      }
      freshList.push(problem);
    }
    emptyDiag.afterFreshnessCheck = freshList.length;
    emptyDiag.visibleCount = freshList.length;
    emptyDiag.hiddenCount = droppedCards.length;
    emptyDiag.hiddenBreakdown = breakdown;
    emptyDiag.droppedCards = droppedCards;
    emptyDiag.normalizedFirstCard = freshList[0] ?? activeList[0] ?? null;

    const parts = Object.entries(breakdown).map(([k, v]) => `${v} ${k}`);
    emptyDiag.summaryText =
      droppedCards.length > 0
        ? `${freshList.length} card(s) loaded, ${droppedCards.length} hidden: ${parts.join(", ")}`
        : `${freshList.length} card(s) loaded, 0 hidden`;

    return {
      problems: freshList,
      lastUpdatedAt: stat.mtime.toISOString(),
      diagnostics: emptyDiag,
    };
  } catch (err) {
    return {
      problems: [],
      lastUpdatedAt: null,
      diagnostics: {
        ...emptyDiag,
        summaryText: `Error reading live file: ${String(err)}`,
      },
    };
  }
}

export async function getLastUpdatedAt(): Promise<string | null> {
  const { lastUpdatedAt } = await loadLiveProblemsDetailed();
  return lastUpdatedAt;
}

export async function getProblems(
  filters?: ProblemFilters,
  options?: { demo?: boolean },
): Promise<Problem[]> {
  const { problems } = await loadLiveProblemsDetailed(options);
  let list = [...problems];

  if (filters?.topic) {
    list = list.filter((p) => p.topic === filters.topic);
  }
  if (filters?.city) {
    const cityLower = filters.city.toLowerCase();
    list = list.filter((p) => p.city.toLowerCase() === cityLower);
  }
  if (filters?.status) {
    list = list.filter((p) => p.status === filters.status);
  }
  if (filters?.query) {
    const q = filters.query.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.summary.toLowerCase().includes(q) ||
          p.city.toLowerCase().includes(q) ||
          p.oneLineIdea.toLowerCase().includes(q),
      );
    }
  }

  list.sort((a, b) =>
    (b.publishedAt ?? b.approvedAt ?? b.createdAt ?? "").localeCompare(
      a.publishedAt ?? a.approvedAt ?? a.createdAt ?? "",
    ),
  );

  return list;
}

export async function getProblem(
  id: string,
  options?: { demo?: boolean },
): Promise<Problem | null> {
  const { problems } = await loadLiveProblemsDetailed(options);
  return problems.find((p) => p.id === id || p.slug === id) ?? null;
}

export async function getBuilders(): Promise<Builder[]> {
  return [];
}

export async function getBuilder(id: string): Promise<Builder | null> {
  void id;
  return null;
}

export async function getFunders(): Promise<Funder[]> {
  return [];
}

export async function getFunder(id: string): Promise<Funder | null> {
  void id;
  return null;
}

export async function getCheckers(): Promise<Checker[]> {
  return [];
}

export async function getBadges(): Promise<Badge[]> {
  return [];
}

export async function getFixedList(): Promise<Fixed[]> {
  return [];
}

export async function getSolvedElsewhereList(): Promise<FixedByOthersRecord[]> {
  const { problems } = await loadLiveProblemsDetailed();
  return problems
    .filter(
      (p) =>
        p.status === "Fixed by others" || p.watchState === "fixed_by_others",
    )
    .map((p) => ({
      id: p.id,
      title: p.title,
      topic: p.topic,
      city: p.city,
      state: p.state,
      solvedBy: "Independent public rollout",
      confirmedAt: p.humanConfirmedAt ?? p.checkedAt ?? p.createdAt,
      note:
        p.fixedByOthersNote ??
        "Confirmed solved outside Solvenation with public proof.",
      proofUrl: p.fixedByOthersProofUrl ?? p.sources[0]?.finalUrl ?? p.sources[0]?.url ?? "",
    }));
}

export async function getPayments(): Promise<Payment[]> {
  return [];
}

export async function getCityBoard(): Promise<CityBoardEntry[]> {
  return [];
}

export async function getProblemOfTheWeek(): Promise<Problem | null> {
  return null;
}

export async function getAdminQueues(): Promise<AdminQueues> {
  return {
    pendingProblems: [],
    pendingChecks: [],
    expiringClaims: [],
  };
}

export async function getPotwArchive(): Promise<Problem[]> {
  return [];
}

export async function getApplications(
  problemId?: string,
): Promise<BuilderApplication[]> {
  void problemId;
  return [];
}

export async function getMessages(problemId?: string): Promise<InSiteMessage[]> {
  void problemId;
  return [];
}

export async function askBuddy(
  message: string,
  context: BuddyContext,
): Promise<BuddyReply> {
  await new Promise((resolve) => setTimeout(resolve, 260));
  return runBuddyScript(message, context);
}

export async function getSiteStats(options?: {
  demo?: boolean;
}): Promise<SiteStats> {
  const { problems, lastUpdatedAt } = await loadLiveProblemsDetailed(options);
  const uniqueCities = new Set(
    problems
      .map((p) => p.city)
      .filter(
        (c) =>
          c &&
          c.toLowerCase() !== "india" &&
          c !== "Not specified in sources",
      ),
  );
  return {
    liveProblemsCount: problems.length,
    fixedCount: 0,
    peopleHelped: 0,
    citiesCount: uniqueCities.size,
    lastUpdatedAt,
  };
}


// ---------------------------------------------------------------------------
// Local jobs
// Written by the jobs module (see JOBS_INTEGRATION.md) to data/live/jobs.json.
// Read fresh on every request, like problems.json. Never throws: no file = no jobs.
// ---------------------------------------------------------------------------

/** Safety net: hide jobs older than this even if the file was not refreshed. */
const JOB_MAX_AGE_DAYS = 30;
const COMPANY_FEEDS = new Set(["greenhouse", "lever", "smartrecruiters"]);

function isUsableJob(value: unknown): value is Job {
  if (!value || typeof value !== "object") return false;
  const j = value as Partial<Job>;
  return (
    typeof j.id === "string" &&
    typeof j.title === "string" &&
    j.title.trim() !== "" &&
    typeof j.city === "string" &&
    j.city.trim() !== "" &&
    j.city.toLowerCase() !== "india" &&
    typeof j.applyUrl === "string" &&
    /^https?:\/\//.test(j.applyUrl) &&
    typeof j.attribution === "string" &&
    j.attribution.trim() !== ""
  );
}

function isJobTask(value: unknown): value is JobTask {
  const t = value as Partial<JobTask> | null;
  return Boolean(t && typeof t.key === "string" && typeof t.label === "string" && typeof t.idea === "string");
}

/** Keep only task keys that exist in this file. No known task = no routine work. */
function readAutomation(value: unknown, known: Set<string>): JobAutomation | null {
  if (!value || typeof value !== "object") return null;
  const a = value as Partial<JobAutomation>;
  const tasks = Array.isArray(a.tasks) ? a.tasks.filter((k) => known.has(k)) : [];
  if (tasks.length === 0) return null;
  return {
    level: a.level === "most" ? "most" : "part",
    tasks,
    evidence: Array.isArray(a.evidence) ? a.evidence.filter((e) => typeof e === "string") : [],
  };
}

/** The job list from the web, kept for 15 minutes. null = not reachable, then the local file is used. */
async function fetchJobsFile(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { next: { revalidate: 900 }, signal: AbortSignal.timeout(8000) });
    return res.ok ? await res.text() : null;
  } catch {
    return null;
  }
}

export async function getJobs(options?: { demo?: boolean }): Promise<JobsData> {
  noStore();
  const empty: JobsData = { jobs: [], tasks: [], areas: [], generatedAt: null, canReport: true, isSample: false };
  if (typeof window !== "undefined") return empty;

  try {
    const fs = await import(/* webpackIgnore: true */ "node:fs/promises");
    const path = await import(/* webpackIgnore: true */ "node:path");
    const useDevFixtures =
      process.env.NODE_ENV !== "production" && Boolean(options?.demo);
    const file = useDevFixtures
      ? path.join(process.cwd(), "dev-fixtures", "jobs.json")
      : path.join(process.cwd(), "data", "live", "jobs.json");

    // On the public site the list comes from GitHub, where a timer updates it (.github/workflows/update-jobs.yml).
    const url = process.env.JOBS_DATA_URL || (process.env.NODE_ENV === "production" ? jobsSource.url : "");
    const online = useDevFixtures || !url ? null : await fetchJobsFile(url);
    const parsed = JSON.parse(online ?? (await fs.readFile(file, "utf-8"))) as Partial<JobsData>;
    // Made-up jobs are only for ?demo=1 in development. The normal page shows real jobs or nothing.
    if (parsed.isSample === true && !useDevFixtures) return empty;
    const tasks = Array.isArray(parsed.tasks) ? parsed.tasks.filter(isJobTask) : [];
    const knownTasks = new Set(tasks.map((t) => t.key));
    const generatedAt = typeof parsed.generatedAt === "string" ? parsed.generatedAt : null;

    // The sample file never changes, so move its dates to today. Else it would be empty after 30 days.
    const move = useDevFixtures && generatedAt ? Date.now() - new Date(generatedAt).getTime() : 0;
    const moved = (iso: string | null) =>
      iso && move ? new Date(new Date(iso).getTime() + move).toISOString() : iso;

    const cutoff = Date.now() - JOB_MAX_AGE_DAYS * 24 * 60 * 60 * 1000;
    const jobs = (Array.isArray(parsed.jobs) ? parsed.jobs : [])
      .filter(isUsableJob)
      .map((j): Job => {
        // Files from the older jobs module can hold pay guessed by Adzuna. Never show a guess as a fact.
        const guessed = (j as { salaryIsEstimate?: boolean }).salaryIsEstimate === true;
        return {
          ...j,
          postedAt: moved(j.postedAt),
          lastSeenAt: moved(j.lastSeenAt),
          salaryMin: guessed ? null : j.salaryMin,
          salaryMax: guessed ? null : j.salaryMax,
          status: j.status === "possibly_closed" ? "possibly_closed" : "active",
          automation: readAutomation(j.automation, knownTasks),
        };
      })
      .filter((j) => {
        // A company's own feed lists only open jobs, so there the day we last saw the job counts.
        const date = COMPANY_FEEDS.has(j.source) ? j.lastSeenAt : j.postedAt;
        return !date || new Date(date).getTime() >= cutoff;
      });

    return {
      jobs,
      tasks,
      areas: Array.isArray(parsed.areas) ? parsed.areas : [],
      generatedAt: moved(generatedAt),
      canReport: online === null,
      isSample: parsed.isSample === true,
    };
  } catch {
    return empty;
  }
}
