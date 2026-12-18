// Placeholder sample data for Solvenation. All names, figures, and outcomes are fictional.

import type {
  CityBoardEntry,
  Fixed,
  FixedByOthersRecord,
  Payment,
} from "@/types";

export const FIXED_LIST: Fixed[] = [
  {
    id: "fixed-01",
    problemId: "prob-09",
    title: "Complaints take weeks to reach the right desk",
    topic: "City services",
    city: "Thane",
    state: "Maharashtra",
    beforeText:
      "Marathi, Hindi, and English citizen complaints sat in a general inbox for 14 days on average before reaching the right civic department.",
    afterText:
      "Incoming complaints are now sorted and routed to the right desk in under 4 hours, with 93% first-pass accuracy across 6 departments.",
    costInr: 190000,
    siteFeeInr: 28500,
    timeTakenDays: 69,
    peopleHelped: 4820,
    builderId: "builder-03",
    funderId: "funder-03",
    checkerId: "checker-01",
    fixedAt: "2026-10-05",
    proofSummary:
      "Verified over 30 live days across 1,420 citizen tickets with local checker Suresh Patil.",
  },
  {
    id: "fixed-02",
    problemId: "prob-archived-ration",
    title: "Ration shop stock updates never reached families before they queued",
    topic: "City services",
    city: "Pune",
    state: "Maharashtra",
    beforeText:
      "Families walked to fair-price shops only to find grain stock had run out, losing half a morning's wages.",
    afterText:
      "Shopkeepers now send one morning SMS code, updating a public ward board and sending alerts to 1,900+ subscribed households.",
    costInr: 115000,
    siteFeeInr: 17250,
    timeTakenDays: 52,
    peopleHelped: 3180,
    builderId: "builder-04",
    funderId: "funder-01",
    checkerId: "checker-02",
    fixedAt: "2026-09-18",
    proofSummary:
      "Ran 30 consecutive days across 14 fair-price shops in Pune with 94% daily update consistency.",
  },
];

export const CITY_BOARD: CityBoardEntry[] = [
  { city: "Thane", state: "Maharashtra", fixesThisMonth: 2, liveProblems: 1 },
  { city: "Pune", state: "Maharashtra", fixesThisMonth: 2, liveProblems: 2 },
  { city: "Nashik", state: "Maharashtra", fixesThisMonth: 1, liveProblems: 1 },
  { city: "Kolhapur", state: "Maharashtra", fixesThisMonth: 1, liveProblems: 1 },
  { city: "Mumbai", state: "Maharashtra", fixesThisMonth: 1, liveProblems: 1 },
  { city: "Nagpur", state: "Maharashtra", fixesThisMonth: 0, liveProblems: 1 },
];

export const PROBLEM_OF_THE_WEEK_ID = "prob-06";

export const POTW_ARCHIVE_IDS = ["prob-06", "prob-04", "prob-03", "prob-09"];

export const SOLVED_ELSEWHERE_LIST: FixedByOthersRecord[] = [
  {
    id: "other-01",
    title: "Property tax bill receipts required an in-person ward visit",
    topic: "City services",
    city: "Pune",
    state: "Maharashtra",
    solvedBy: "Municipal IT Department",
    confirmedAt: "2026-11-28",
    note: "The municipal corporation launched direct WhatsApp receipt downloads on its own portal. Confirmed live by a local checker.",
    proofUrl: "https://example.com/pune-tax-receipt-portal-live",
  },
  {
    id: "other-02",
    title: "District bus pass renewals had no online queue status",
    topic: "City services",
    city: "Nagpur",
    state: "Maharashtra",
    solvedBy: "State Transport Digital Wing",
    confirmedAt: "2026-12-04",
    note: "State transport rolled out live SMS token tracking across Nagpur depots. Closed here with proof so funders do not double-spend.",
    proofUrl: "https://example.com/nagpur-bus-pass-status-live",
  },
];

export const PEOPLE_HELPED_TOTAL = 8000;

export const PAYMENTS: Payment[] = [
  {
    id: "pay-01",
    problemId: "prob-09",
    stepId: "step-09-3",
    funderId: "funder-03",
    builderId: "builder-03",
    grossAmountInr: 50000,
    siteFeeInr: 7500,
    builderAmountInr: 42500,
    status: "released",
    updatedAt: "2026-10-05",
  },
  {
    id: "pay-02",
    problemId: "prob-03",
    stepId: "step-03-1",
    funderId: "funder-03",
    builderId: "builder-01",
    grossAmountInr: 55000,
    siteFeeInr: 8250,
    builderAmountInr: 46750,
    status: "released",
    updatedAt: "2026-11-04",
  },
  {
    id: "pay-03",
    problemId: "prob-03",
    stepId: "step-03-2",
    funderId: "funder-03",
    builderId: "builder-01",
    grossAmountInr: 65000,
    siteFeeInr: 9750,
    builderAmountInr: 55250,
    status: "held",
    updatedAt: "2026-11-05",
  },
];
