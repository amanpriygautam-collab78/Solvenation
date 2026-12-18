import Link from "next/link";
import { Buddy } from "@/components/Buddy";

export default function NotFound() {
  return (
    <section className="mx-auto flex max-w-2xl flex-col items-center justify-center px-4 py-20 text-center sm:px-6">
      <Buddy mood="confused" size={140} />
      <p className="mt-4 rounded-full bg-sunken px-3 py-1 text-xs font-semibold uppercase tracking-widest text-text-2">
        404
      </p>
      <h1 className="mt-4 font-serif text-3xl font-normal tracking-tight text-text sm:text-4xl">
        This page wandered off. Let&rsquo;s get you back.
      </h1>
      <p className="mt-3 max-w-md text-base text-text-2">
        The link may be old, or that problem has moved. You can head back to the
        board and browse all live local problems.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/problems"
          className="btn-chunky rounded-full border border-primary-hover bg-primary px-6 py-3 text-base font-semibold text-on-primary hover:bg-primary-hover"
        >
          Browse problems
        </Link>
        <Link
          href="/"
          className="rounded-full border border-border bg-surface px-6 py-3 text-base font-semibold text-text hover:bg-sunken"
        >
          Go home
        </Link>
      </div>
    </section>
  );
}
