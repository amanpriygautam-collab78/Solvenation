export function ProblemsSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading problems"
      className="mx-auto max-w-7xl px-4 py-8 sm:px-6"
    >
      <div className="h-9 w-56 rounded-xl bg-sunken" />
      <div className="mt-2 h-5 w-80 max-w-full rounded-lg bg-sunken" />

      <div className="mt-6 rounded-[16px] border border-border bg-surface p-4">
        <div className="grid gap-3 md:grid-cols-4">
          <div className="h-10 rounded-full bg-sunken" />
          <div className="h-10 rounded-full bg-sunken" />
          <div className="h-10 rounded-full bg-sunken" />
          <div className="h-10 rounded-full bg-sunken" />
        </div>
      </div>

      <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="overflow-hidden rounded-[16px] border border-border bg-surface"
          >
            <div className="h-10 bg-sunken" />
            <div className="space-y-3 p-5">
              <div className="h-5 w-28 rounded-full bg-sunken" />
              <div className="h-6 w-full rounded-lg bg-sunken" />
              <div className="h-6 w-4/5 rounded-lg bg-sunken" />
              <div className="h-16 w-full rounded-xl bg-sunken" />
              <div className="flex justify-between pt-3">
                <div className="h-4 w-28 rounded bg-sunken" />
                <div className="h-4 w-20 rounded bg-sunken" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
