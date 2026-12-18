import { notFound } from "next/navigation";
import { loadLiveProblemsDetailed } from "@/lib/api";
import { formatDateTime } from "@/lib/formatDate";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Dev Health — Solvenation",
};

export default async function DevHealthPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  const { diagnostics } = await loadLiveProblemsDetailed();

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 space-y-8">
      <div>
        <span className="inline-flex rounded-full bg-sticker-marigold px-3 py-0.5 text-xs font-bold uppercase text-on-sticker">
          Dev only
        </span>
        <h1 className="mt-2 font-serif text-3xl font-normal text-text">
          Live Feed Health (/dev/health)
        </h1>
        <p className="mt-1 text-sm text-text-2">{diagnostics.summaryText}</p>
      </div>

      <section className="rounded-[16px] border border-border bg-surface p-6 space-y-2 text-sm">
        <h2 className="font-serif text-xl font-normal text-text">
          Source File Read at Request Time
        </h2>
        <p>
          <strong>Path:</strong> <code>{diagnostics.filePath}</code>
        </p>
        <p>
          <strong>Exists:</strong> {String(diagnostics.fileExists)} &middot;{" "}
          <strong>Size:</strong> {diagnostics.fileSizeBytes} bytes &middot;{" "}
          <strong>Modified:</strong>{" "}
          {diagnostics.fileMtimeIso
            ? formatDateTime(diagnostics.fileMtimeIso)
            : "Never"}
        </p>
      </section>

      <section className="rounded-[16px] border border-border bg-surface p-6">
        <h2 className="font-serif text-xl font-normal text-text mb-4">
          Filter Pipeline Counts
        </h2>
        <dl className="grid gap-3 sm:grid-cols-2 text-sm">
          <div className="rounded-xl border border-border bg-bg p-3">
            <dt className="text-text-2">Raw JSON cards</dt>
            <dd className="font-serif text-2xl text-text">
              {diagnostics.rawCount}
            </dd>
          </div>
          <div className="rounded-xl border border-border bg-bg p-3">
            <dt className="text-text-2">After schema validation</dt>
            <dd className="font-serif text-2xl text-text">
              {diagnostics.afterSchemaValidation}
            </dd>
          </div>
          <div className="rounded-xl border border-border bg-bg p-3">
            <dt className="text-text-2">After ISO date parsing</dt>
            <dd className="font-serif text-2xl text-text">
              {diagnostics.afterDateParsing}
            </dd>
          </div>
          <div className="rounded-xl border border-border bg-bg p-3">
            <dt className="text-text-2">After allowed status</dt>
            <dd className="font-serif text-2xl text-text">
              {diagnostics.afterAllowedStatus}
            </dd>
          </div>
          <div className="rounded-xl border border-border bg-bg p-3">
            <dt className="text-text-2">After paused &amp; linkOk</dt>
            <dd className="font-serif text-2xl text-text">
              {diagnostics.afterPausedAndLinkCheck}
            </dd>
          </div>
          <div className="rounded-xl border border-border bg-bg p-3">
            <dt className="text-text-2">Visible after freshness (&lt;=60d)</dt>
            <dd className="font-serif text-2xl text-primary">
              {diagnostics.visibleCount}
            </dd>
          </div>
        </dl>
      </section>

      <section className="rounded-[16px] border border-border bg-surface p-6 space-y-3">
        <h2 className="font-serif text-xl font-normal text-text">
          Hidden / Dropped Cards ({diagnostics.hiddenCount})
        </h2>
        {diagnostics.droppedCards.length === 0 ? (
          <p className="text-sm text-text-2">No cards dropped.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {diagnostics.droppedCards.map((c) => (
              <li
                key={c.id + c.reason}
                className="rounded-xl border border-border bg-bg p-3"
              >
                <code>{c.id}</code> — <strong>{c.title}</strong>
                <div className="text-xs text-money mt-1">{c.reason}</div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
