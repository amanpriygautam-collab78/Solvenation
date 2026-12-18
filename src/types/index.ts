export type Topic =
  | "Health"
  | "Farming"
  | "Education"
  | "Small business"
  | "City services"
  | "Safety and transparency";

export type ProblemStatus =
  | "Spotted"
  | "Many are facing this"
  | "Funded"
  | "In progress"
  | "Fixed"
  | "Fixed by others"
  | "Stale"
  | "Reopened";

export type WatchState = "open" | "possibly_fixed" | "fixed_by_others" | "stale";

export interface WatchEvidence {
  url: string;
  outlet: string;
  date: string;
  areaLevel: "city" | "district" | "state" | "national";
  isLiveNotAnnounced: boolean;
  summary: string;
}

/** Data shape for future follower & "Me too" check-ins ("Still facing this?") */
export interface FollowerCheckIn {
  id: string;
  problemId: string;
  prompt: "Still facing this?";
  response?: "yes_still_facing" | "fixed_for_me" | "not_sure";
  proofUrl?: string;
  respondedAt?: string;
}

export interface FixedByOthersRecord {
  id: string;
  title: string;
  topic: Topic;
  city: string;
  state: string;
  solvedBy: string;
  confirmedAt: string;
  note: string;
  proofUrl: string;
}

export type SourceType =
  | "news"
  | "tender"
  | "complaint"
  | "job post"
  | "record"
  | "challenge";

export type UserRole =
  | "Visitor"
  | "Builder"
  | "Funder"
  | "Local checker";

export type Locale = "en" | "hi" | "mr";

export type BuilderLevel = "Sprout" | "Sapling" | "Tree" | "Grove";

export type VerificationStatus = "Not verified" | "Pending" | "Verified";

export type AccountRole = "Builder" | "Funder" | "Local checker";

export type FunderOrgType =
  | "NGO"
  | "Company"
  | "Government office"
  | "Group";

export interface DemoAccount {
  id: string;
  name: string;
  city: string;
  state: string;
  roles: AccountRole[];
  verificationStatus: VerificationStatus;
  /** Private — never displayed on public profile */
  email?: string;
  /** Private — never displayed on public profile */
  phone?: string;
  // Builder fields
  skills: string[];
  pastWorkLink?: string;
  languages: string[];
  workStyle?: "Solo" | "Team";
  // Funder fields
  orgName?: string;
  orgType?: FunderOrgType;
  funderTopics?: Topic[];
  contactPerson?: string;
  // Local checker fields
  wardOrArea?: string;
  areaKnowledge?: string;
  // Stats & settings
  fixedCount: number;
  streakWeeks: number;
  badges: BadgeId[];
  notifications: {
    stepUpdates: boolean;
    cityProblems: boolean;
    weeklySummary: boolean;
  };
  joinedAt: string;
}

export type BadgeId =
  | "First Fix"
  | "Local Hero"
  | "Quick Responder"
  | "Sharp Eye";

export interface Source {
  id: string;
  type: SourceType;
  title: string;
  publisher: string;
  /** Outlet name exported by the live pipeline */
  outlet?: string;
  date: string;
  url: string;
  /** Resolved publisher URL when available (preferred over redirect/aggregator url) */
  finalUrl?: string;
  /** Explicit link health flag from pipeline; false shows "link may be broken" */
  linkOk?: boolean;
  /** ISO UTC timestamp when the link was last checked */
  checkedAt?: string;
}

export interface StatusEvent {
  id: string;
  status: ProblemStatus;
  date: string;
  note: string;
  actorName?: string;
}

export interface Brief {
  fullPlan: string;
  localNotes: string;
  /** Kept optional in type for backwards compatibility; never displayed publicly on UI */
  funderContact?: string;
}

export interface Step {
  id: string;
  title: string;
  description: string;
  amountInr: number;
  status: "upcoming" | "in_progress" | "submitted" | "approved";
  isPrototype?: boolean;
  isHoldback?: boolean;
}

export interface ApplicationScoreBreakdown {
  /** Plan fit with "What counts as fixed" (max 30) */
  planFit: number;
  /** Local knowledge: same area or local checker vouches (max 20) */
  localKnowledge: number;
  /** Track record: verified fixes, level (max 20) */
  trackRecord: number;
  /** Timeline realism (max 15) */
  timeline: number;
  /** Price against budget (max 15) */
  priceFit: number;
  /** Total out of 100 */
  total: number;
}

export type ApplicationStatus =
  | "open"
  | "picked"
  | "auto_picked"
  | "not_picked"
  | "waitlist"
  | "teammate_requested"
  | "dropped_out";

export interface BuilderApplication {
  id: string;
  problemId: string;
  builderId: string;
  builderName: string;
  builderCity: string;
  builderLevel: BuilderLevel;
  isFirstTimeBuilder: boolean;
  checkerVouchedBy?: string;
  shortPlan: string;
  timelineDays: number;
  proposedPriceInr: number;
  similarPastWork: string[];
  demoLink?: string;
  availability: string;
  submittedAt: string;
  scores: ApplicationScoreBreakdown;
  shortlisted: boolean;
  isReservedFirstTimeSlot?: boolean;
  shortlistReason?: string;
  status: ApplicationStatus;
  feedbackNote?: string;
}

export interface InSiteMessage {
  id: string;
  problemId: string;
  senderRole: "Funder" | "Builder";
  senderName: string;
  body: string;
  sentAt: string;
}

export type StatementBasis = "from_sources" | "suggestion";

export interface TaggedStatement {
  text: string;
  basis: StatementBasis;
}

export interface TaggedStep {
  step: number;
  text: string;
  basis: StatementBasis;
}

export interface DetailedWhatCouldBeBuilt {
  solutionName: string;
  whatItIs: TaggedStatement[];
  whoUsesIt: {
    affectedPeople: TaggedStatement[];
    operators: TaggedStatement[];
  };
  keyFeatures: TaggedStatement[];
  howItWorks: TaggedStep[];
  dataNeeded: TaggedStatement[];
  suggestedStack: TaggedStatement[];
  firstVersionScope: {
    inV1: TaggedStatement[];
    outOfV1: TaggedStatement[];
    targetWeeks: string;
  };
  risksAndLimits: {
    privacy: TaggedStatement;
    adoption: TaggedStatement;
    accuracy: TaggedStatement;
  };
  existingTools: TaggedStatement[];
  successMeasures: TaggedStatement[];
  effortWeeks: string;
  assumptions: TaggedStatement[];
  confidence: "low" | "medium" | "high";
}

export interface ExtractedLocation {
  text: string;
  level: "ward" | "locality" | "village" | "town" | "district" | "state" | null;
  sourceUrl: string | null;
}

export interface OfficialContact {
  orgName: string;
  role: string;
  phone: string | null;
  email: string | null;
  website: string | null;
  address: string | null;
  sourceUrl: string;
  verifiedAt: string;
}

export interface ProcurementDetails {
  authority?: string;
  scope?: string;
  requirements?: string[];
  estimatedValueAsStated?: string | null;
  deadline?: string | null;
  eligibility?: string[];
  submissionProcess?: string | null;
  documentLink?: string | null;
}

export interface Problem {
  id: string;
  slug: string;
  recordType?: "problem" | "open_tender";
  procurement?: ProcurementDetails;
  title: string;
  summary: string;
  topic: Topic;
  city: string;
  state: string;
  status: ProblemStatus;
  whoPays: string;
  fundingAmount: number;
  fundersCount: number;
  meTooCount: number;
  oneLineIdea: string;
  whatCouldBeBuilt?: DetailedWhatCouldBeBuilt;
  location?: ExtractedLocation;
  officialContact?: OfficialContact | null;
  brief: Brief;
  whatCountsAsFixed: [string, string, string];
  sources: Source[];
  statusHistory: StatusEvent[];
  steps: Step[];
  builderId?: string;
  funderId?: string;
  checkerId?: string;
  claimedAt?: string;
  /** Days remaining in the 7-day application window for funded problems above ₹25,000 */
  applicationWindowDaysLeft?: number;
  /** True when backed by an official source or 2+ independent sources */
  verified?: boolean;
  /** True for deaths, crime, or health scares requiring calm human wording */
  sensitive?: boolean;
  /** ISO date when a human approved/checked this summary */
  approvedAt?: string;
  /** Auto-publish mode metadata */
  reviewStatus?: "auto" | "human_checked";
  publishedAt?: string;
  pausedReason?: string | null;
  /** Stage 6 'Keep it true' watcher fields */
  checkedAt?: string;
  humanConfirmedAt?: string;
  watchState?: WatchState;
  watchEvidence?: WatchEvidence[];
  fixedByOthersNote?: string;
  fixedByOthersProofUrl?: string;
  createdAt: string;
}

export interface Badge {
  id: BadgeId;
  label: string;
  description: string;
}

export interface Builder {
  id: string;
  name: string;
  city: string;
  state: string;
  bio: string;
  skills: string[];
  fixedCount: number;
  level: BuilderLevel;
  badges: BadgeId[];
  streakWeeks: number;
  activeProblemIds: string[];
}

export interface Funder {
  id: string;
  name: string;
  kind: "NGO" | "Trust" | "Company" | "Traders' group";
  city: string;
  state: string;
  about: string;
  fundedProblemIds: string[];
  avgApprovalHours: number;
  badges: BadgeId[];
}

export interface Checker {
  id: string;
  name: string;
  city: string;
  state: string;
  roleNote: string;
  checksCompleted: number;
  accuracyPercent: number;
  badges: BadgeId[];
}

export interface Fixed {
  id: string;
  problemId: string;
  title: string;
  topic: Topic;
  city: string;
  state: string;
  beforeText: string;
  afterText: string;
  costInr: number;
  siteFeeInr: number;
  timeTakenDays: number;
  peopleHelped: number;
  builderId: string;
  funderId: string;
  checkerId: string;
  fixedAt: string;
  proofSummary: string;
}

export interface Payment {
  id: string;
  problemId: string;
  stepId: string;
  funderId: string;
  builderId: string;
  grossAmountInr: number;
  siteFeeInr: number;
  builderAmountInr: number;
  status: "held" | "released" | "refunded";
  updatedAt: string;
}

export interface CityBoardEntry {
  city: string;
  state: string;
  fixesThisMonth: number;
  liveProblems: number;
}

export interface ProblemFilters {
  topic?: Topic;
  city?: string;
  status?: ProblemStatus;
  query?: string;
}

export interface AdminQueues {
  pendingProblems: Problem[];
  pendingChecks: Problem[];
  expiringClaims: Problem[];
}

export interface SiteStats {
  liveProblemsCount: number;
  fixedCount: number;
  peopleHelped: number;
  citiesCount: number;
  lastUpdatedAt: string | null;
}

export function isSeriousTopic(topic: Topic): boolean {
  return topic === "Health" || topic === "Safety and transparency";
}

export type BuddyExpression =
  | "idle"
  | "happy"
  | "grabbed"
  | "nervous"
  | "dizzy"
  | "whee"
  | "falling"
  | "oof"
  | "ouch"
  | "recovering"
  | "landed"
  | "tickled"
  | "sleepy"
  | "thinking"
  | "talking";

export interface BuddySettings {
  physics: boolean;
  sound: boolean;
  hidden: boolean;
}

export interface BuddyAction {
  type: "navigate";
  label: string;
  href: string;
}

export interface BuddyContext {
  pathname: string;
  role: UserRole;
  city?: string;
  problemId?: string;
  problemTitle?: string;
  problemSummary?: string;
  problemOneLineIdea?: string;
}

export interface BuddyReply {
  text: string;
  chips: string[];
  actions?: BuddyAction[];
}
