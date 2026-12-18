import type { ProblemStatus } from "@/types";

export function StatusPill({
  status,
  className = "",
}: {
  status: ProblemStatus;
  className?: string;
}) {
  const styleMap: Record<ProblemStatus, string> = {
    Spotted: "bg-sunken text-text border border-border",
    "Many are facing this":
      "bg-sticker-marigold text-on-sticker border border-transparent",
    Funded: "bg-money-tint text-money border border-transparent",
    "In progress": "bg-primary-tint text-primary border border-transparent",
    Fixed: "bg-primary text-on-primary border border-transparent",
    "Fixed by others": "bg-sunken text-text-2 border border-border-strong",
    Stale: "bg-sunken text-text-2 border border-border",
    Reopened: "bg-transparent text-money border border-money",
  };

  return (
    <span
      className={[
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold leading-5",
        styleMap[status],
        className,
      ].join(" ")}
    >
      <StatusIcon status={status} />
      <span>{status}</span>
    </span>
  );
}

function StatusIcon({ status }: { status: ProblemStatus }) {
  switch (status) {
    case "Spotted":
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
          <path d="M1.5 8s2.5-4 6.5-4 6.5 4 6.5 4-2.5 4-6.5 4-6.5-4-6.5-4Z" />
          <circle cx="8" cy="8" r="1.8" fill="currentColor" stroke="none" />
        </svg>
      );
    case "Many are facing this":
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
          <circle cx="5.5" cy="5.5" r="2" />
          <circle cx="11" cy="6" r="1.7" />
          <path d="M2 13c0-2 1.6-3.2 3.5-3.2S9 11 9 13" />
          <path d="M10.5 10c1.6.2 3 1.2 3 3" />
        </svg>
      );
    case "Funded":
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
          <path d="M4.5 3.5h7M4.5 6.5h7M5 3.5c2.2 0 3.8 1 3.8 2.8S7.2 9 5 9l4.8 4" />
        </svg>
      );
    case "In progress":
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
          <path d="M8 5v3.2l2.2 1.3" />
        </svg>
      );
    case "Fixed":
      return (
        <svg
          width="13"
          height="13"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M3 8.5l3.2 3.2L13 4.8" />
        </svg>
      );
    case "Fixed by others":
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
          <path d="M5.5 8.2l1.8 1.8 3.2-3.4" />
        </svg>
      );
    case "Stale":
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
          <path d="M8 5v3l2 1" />
        </svg>
      );
    case "Reopened":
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
          <path d="M3.5 8A4.5 4.5 0 1 1 5 11.4" />
          <path d="M3.5 4.5V8H7" />
        </svg>
      );
  }
}
