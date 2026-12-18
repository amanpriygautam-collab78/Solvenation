import Link from "next/link";

export const metadata = {
  title: "How we make these cards — Solvenation",
  description:
    "How Solvenation gathers public sources, checks claims, auto-publishes safely, and pauses cards when links break or issues get solved.",
};

export default function HowWeMakeCardsPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">
        Transparency
      </p>
      <h1 className="mt-3 font-serif text-4xl font-normal tracking-tight text-text sm:text-5xl">
        How we make these cards
      </h1>
      <p className="mt-4 text-base leading-relaxed text-text-2">
        Every problem card on Solvenation starts from real Indian public sources
        — government portals, open records, official tenders, and major news
        outlets. Here is the exact process we use, in plain words.
      </p>

      <div className="mt-8 space-y-6 text-base leading-relaxed text-text">
        <section className="rounded-[16px] border border-border bg-surface p-6 space-y-2.5">
          <h2 className="font-serif text-2xl font-normal text-text">
            1. Gathering public sources
          </h2>
          <p className="text-text-2">
            Our automated pipeline reads public RSS feeds, open data APIs, and
            official notices on a polite schedule. We never log in, never bypass
            paywalls or CAPTCHAs, and never store full article text or personal
            data.
          </p>
        </section>

        <section className="rounded-[16px] border border-border bg-surface p-6 space-y-2.5">
          <h2 className="font-serif text-2xl font-normal text-text">
            2. AI drafting + Claim check
          </h2>
          <p className="text-text-2">
            An AI step drafts a plain-English summary and a sectioned{" "}
            <strong className="font-semibold text-text">
              What could be built
            </strong>{" "}
            outline, tagging every statement as either{" "}
            <strong className="font-semibold text-primary">
              From the sources
            </strong>{" "}
            or <strong className="font-semibold text-text">Our suggestion</strong>.
            A second Claim Check pass then compares every sentence against the
            fetched source text and removes anything unsupported. If too much is
            removed, the card is held back.
          </p>
        </section>

        <section className="rounded-[16px] border border-border bg-surface p-6 space-y-3">
          <h2 className="font-serif text-2xl font-normal text-text">
            3. Auto-published vs. Checked by a person
          </h2>
          <p className="text-text-2">
            Until full human review covers every card, a card may be{" "}
            <strong className="font-semibold text-text">auto-published</strong>{" "}
            only if it passes all 7 safety gates:
          </p>
          <ol className="list-decimal space-y-1.5 pl-5 text-sm text-text-2">
            <li>
              Backed by at least 1 official source OR 2 independent major
              outlets.
            </li>
            <li>Every source link verified live (HTTP 200).</li>
            <li>Software-fixable tech-fit score of at least 7 out of 8.</li>
            <li>
              Not sensitive (no deaths, crime, health scares, minors, named
              individuals, politics, or communal topics — those always wait for
              a person).
            </li>
            <li>
              Not already flagged as possibly fixed or solved elsewhere.
            </li>
            <li>Within our freshness windows.</li>
            <li>Under our cap of 15 auto-published cards per day.</li>
          </ol>
          <p className="text-sm text-text-2">
            Every card clearly tells you whether it was{" "}
            <strong className="text-text">
              Auto-published (not yet checked by a person)
            </strong>{" "}
            or{" "}
            <strong className="text-text">Checked by a person</strong>, with the
            date. Everything that does not pass all 7 gates is held privately
            and never shown publicly.
          </p>
        </section>

        <section className="rounded-[16px] border border-border bg-surface p-6 space-y-2.5">
          <h2 className="font-serif text-2xl font-normal text-text">
            4. Daily safety re-checks &amp; auto-pause
          </h2>
          <p className="text-text-2">
            Every day, we re-check the source links and official institutional
            contacts on published cards and run our Already-fixed watcher. If a
            source link dies or evidence suggests the problem was already solved
            elsewhere, the card is{" "}
            <strong className="font-semibold text-text">auto-paused</strong> and
            hidden from the public feed until a person checks it.
          </p>
        </section>

        <section className="rounded-[16px] border border-border bg-surface p-6 space-y-2.5">
          <h2 className="font-serif text-2xl font-normal text-text">
            5. Spotted a mistake?
          </h2>
          <p className="text-text-2">
            Every problem card has{" "}
            <strong className="font-semibold text-text">
              Report a mistake
            </strong>{" "}
            and{" "}
            <strong className="font-semibold text-text">
              Report wrong contact
            </strong>{" "}
            links. Reports go straight into our review queue.
          </p>
        </section>

        <div className="flex flex-wrap gap-3 pt-2">
          <Link
            href="/problems"
            className="btn-chunky rounded-full border border-primary-hover bg-primary px-6 py-2.5 text-sm font-semibold text-on-primary hover:bg-primary-hover"
          >
            Browse live problems
          </Link>
          <Link
            href="/about"
            className="rounded-full border border-border-strong bg-surface px-6 py-2.5 text-sm font-semibold text-text hover:bg-sunken"
          >
            About Solvenation
          </Link>
        </div>
      </div>
    </div>
  );
}
