import Link from "next/link";
import type { LiveLoadDiagnostics } from "@/lib/api";

export function DevDiagnosticsBanner({
  diagnostics,
}: {
  diagnostics: LiveLoadDiagnostics;
}) {
  if (process.env.NODE_ENV === "production") {
    return null;
  }

  return (
    <div
      role="status"
      className="no-print border-b border-border bg-sunken px-4 py-2 text-xs text-text-2"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
        <span>
          <strong className="font-semibold text-text">Dev feed status:</strong>{" "}
          {diagnostics.summaryText}
        </span>
        <Link
          href="/dev/health"
          className="font-semibold text-primary underline underline-offset-4 hover:text-primary-hover"
        >
          Open /dev/health
        </Link>
      </div>
    </div>
  );
}
