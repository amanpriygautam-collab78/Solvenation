import type { VerificationStatus } from "@/types";

export const VERIFICATION_EXPLANATIONS: Record<VerificationStatus, string> = {
  "Not verified":
    "Not verified yet. Add a past work link or complete one local check to start.",
  Pending:
    "Verification pending. A local checker or admin is reviewing your details.",
  Verified:
    "Verified member. Identity and local city confirmed by Solvenation.",
};

export function VerificationBadge({
  status,
  showExplanation = false,
  className = "",
}: {
  status: VerificationStatus;
  showExplanation?: boolean;
  className?: string;
}) {
  const pillStyle: Record<VerificationStatus, string> = {
    "Not verified": "border border-border bg-sunken text-text-2",
    Pending: "border border-transparent bg-sticker-marigold text-on-sticker",
    Verified: "border border-transparent bg-primary text-on-primary",
  };

  return (
    <div className={`inline-flex flex-col gap-1 ${className}`}>
      <span
        className={[
          "inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold leading-5",
          pillStyle[status],
        ].join(" ")}
      >
        <BadgeIcon status={status} />
        <span>{status}</span>
      </span>
      {showExplanation && (
        <p className="text-xs leading-relaxed text-text-2">
          {VERIFICATION_EXPLANATIONS[status]}
        </p>
      )}
    </div>
  );
}

function BadgeIcon({ status }: { status: VerificationStatus }) {
  if (status === "Verified") {
    return (
      <svg
        width="13"
        height="13"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M3 8.5l3.2 3.2L13 4.8" />
      </svg>
    );
  }

  if (status === "Pending") {
    return (
      <svg
        width="13"
        height="13"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="8" cy="8" r="5.5" />
        <path d="M8 5v3.2l2 1.2" />
      </svg>
    );
  }

  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="8" cy="8" r="5.5" />
      <path d="M5.5 8h5" />
    </svg>
  );
}
