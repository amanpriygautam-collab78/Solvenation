import Link from "next/link";

export const metadata = {
  title: "Audio Credits — Solvenation",
  description:
    "Track titles, artists, sources, licences, and links for Solvenation's optional background music.",
};

interface TrackCredit {
  slot: "Calm" | "Phonk";
  filename: string;
  title: string;
  artist: string;
  source: string;
  licence: string;
  link: string;
}

// Fill in the details below after placing calm.mp3 and phonk.mp3 in /public/audio/
const TRACK_CREDITS: TrackCredit[] = [
  {
    slot: "Calm",
    filename: "/public/audio/calm.mp3",
    title: "[Fill in Calm track title]",
    artist: "[Fill in Artist name]",
    source: "[Fill in Source, e.g. Pixabay Music / Free Music Archive]",
    licence: "[Fill in Licence, e.g. CC BY 4.0 / Pixabay Content License]",
    link: "[Fill in original track URL]",
  },
  {
    slot: "Phonk",
    filename: "/public/audio/phonk.mp3",
    title: "[Fill in Phonk track title]",
    artist: "[Fill in Artist name]",
    source: "[Fill in Source, e.g. Pixabay Music / Free Music Archive]",
    licence: "[Fill in Licence, e.g. CC BY 4.0 / Pixabay Content License]",
    link: "[Fill in original track URL]",
  },
];

export default function CreditsPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">
        Credits &amp; Licences
      </p>
      <h1 className="mt-3 font-serif text-4xl font-normal tracking-tight text-text">
        Background music credits
      </h1>
      <p className="mt-3 text-base text-text-2">
        Background music on Solvenation is always off by default, never
        autoplays, and pauses automatically on sensitive pages. Below are the
        attribution details for each optional track.
      </p>

      <div className="mt-8 space-y-5">
        {TRACK_CREDITS.map((track) => (
          <section
            key={track.slot}
            className="rounded-[16px] border border-border bg-surface p-6 space-y-2.5 text-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-2xl font-normal text-text">
                {track.slot} track
              </h2>
              <code className="rounded-full border border-border bg-sunken px-2.5 py-0.5 text-xs text-text-2">
                {track.filename}
              </code>
            </div>
            <dl className="grid gap-2 pt-2 sm:grid-cols-[110px_1fr]">
              <dt className="font-semibold text-text-2">Title</dt>
              <dd className="text-text">{track.title}</dd>
              <dt className="font-semibold text-text-2">Artist</dt>
              <dd className="text-text">{track.artist}</dd>
              <dt className="font-semibold text-text-2">Source</dt>
              <dd className="text-text">{track.source}</dd>
              <dt className="font-semibold text-text-2">Licence</dt>
              <dd className="text-text">{track.licence}</dd>
              <dt className="font-semibold text-text-2">Link</dt>
              <dd className="text-text-2 break-all">{track.link}</dd>
            </dl>
          </section>
        ))}
      </div>

      <div className="mt-8">
        <Link
          href="/"
          className="text-sm font-semibold text-primary underline decoration-border-strong underline-offset-4 hover:text-primary-hover"
        >
          &larr; Back to Solvenation
        </Link>
      </div>
    </div>
  );
}
