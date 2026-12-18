import { ComingSoonPage } from "@/components/ComingSoonPage";
import { StatusPill } from "@/components/StatusPill";
import { getSolvedElsewhereList } from "@/lib/api";
import { FEATURES } from "@/lib/features";
import { formatDate } from "@/lib/formatDate";

export const metadata = {
  title: "Fixed — Solvenation",
  description: "Confirmed fixes and problems solved independently elsewhere.",
};

export default async function FixedListPage() {
  const solvedElsewhere = await getSolvedElsewhereList();

  if (!FEATURES.fixedPageInNav && solvedElsewhere.length === 0) {
    return (
      <ComingSoonPage
        title="Fixed & Proven is coming soon"
        description="Verified fixes will appear here only after real software solutions run for 30 days and are confirmed with public proof."
      />
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12">
      <div className="max-w-2xl">
        <StatusPill status="Fixed by others" />
        <h1 className="mt-3 font-serif text-4xl font-normal tracking-tight text-text">
          Solved elsewhere
        </h1>
        <p className="mt-2 text-base text-text-2">
          Problems spotted from public sources that were later confirmed solved
          independently with public proof.
        </p>
      </div>

      <div className="mt-8 grid gap-5 md:grid-cols-2">
        {solvedElsewhere.map((item) => (
          <article
            key={item.id}
            className="flex flex-col rounded-[16px] border border-border bg-surface p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-2">
              <StatusPill status="Fixed by others" />
              <span>
                {item.city} &middot; Confirmed {formatDate(item.confirmedAt)}
              </span>
            </div>
            <h2 className="mt-3 font-serif text-xl font-normal text-text">
              {item.title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-text-2">
              {item.note}
            </p>
            {item.proofUrl && (
              <div className="mt-auto border-t border-border pt-3.5 mt-4 text-xs">
                <a
                  href={item.proofUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-primary underline underline-offset-4 hover:text-primary-hover"
                >
                  View proof
                </a>
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
