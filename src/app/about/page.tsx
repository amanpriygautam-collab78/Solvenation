import Link from "next/link";

export const metadata = {
  title: "About — Solvenation",
  description:
    "How Solvenation gathers, checks, and publishes real local problems from public Indian sources.",
};

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">
        About Solvenation
      </p>
      <h1 className="mt-3 font-serif text-4xl font-normal tracking-tight text-text sm:text-5xl">
        Spot it. Fix it. Prove it.
      </h1>

      <div className="mt-8 space-y-6 text-base leading-relaxed text-text">
        <p>
          Solvenation is a public notice board of real local problems in India
          that software can help fix — such as missing public status boards,
          manual paperwork bottlenecks, or hard-to-reach citizen alerts.
        </p>

        <section className="rounded-[16px] border border-border bg-surface p-6 space-y-3">
          <h2 className="font-serif text-2xl font-normal text-text">
            Where problems come from
          </h2>
          <p className="text-text-2">
            We collect public items from Indian news outlets, government tenders
            and challenges, civic grievance summaries, and open public records.
            AI helps draft a plain-English summary from the fetched text, and a
            person checks every card and its original source links before it
            appears on the site.
          </p>
        </section>

        <section className="rounded-[16px] border border-border bg-surface p-6 space-y-3">
          <h2 className="font-serif text-2xl font-normal text-text">
            What is live right now
          </h2>
          <p className="text-text-2">
            Right now, the live problem board is open for browsing and
            suggesting new problems. Funding, builder applications, and
            &ldquo;Me too&rdquo; counts are coming soon — we do not show fake
            numbers or placeholder funding while those tools are being built.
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
            href="/suggest"
            className="rounded-full border border-border-strong bg-surface px-6 py-2.5 text-sm font-semibold text-text hover:bg-sunken"
          >
            Suggest a problem
          </Link>
        </div>
      </div>
    </div>
  );
}
