import Link from "next/link";

export function ComingSoonPage({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="mx-auto max-w-2xl px-4 py-16 text-center sm:px-6">
      <div className="rounded-[16px] border border-border bg-surface p-8 sm:p-10">
        <span className="inline-flex rounded-full border border-border bg-sunken px-3 py-1 text-xs font-semibold uppercase tracking-wider text-text-2">
          Coming soon
        </span>
        <h1 className="mt-4 font-serif text-3xl font-normal text-text sm:text-4xl">
          {title}
        </h1>
        <p className="mt-3 text-base leading-relaxed text-text-2">
          {description}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/problems"
            className="btn-chunky rounded-full border border-primary-hover bg-primary px-6 py-2.5 text-sm font-semibold text-on-primary hover:bg-primary-hover"
          >
            Browse live problems
          </Link>
          <Link
            href="/suggest"
            className="rounded-full border border-border-strong bg-bg px-6 py-2.5 text-sm font-semibold text-text hover:bg-sunken"
          >
            Suggest a problem
          </Link>
        </div>
      </div>
    </div>
  );
}
