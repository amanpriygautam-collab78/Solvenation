"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAppState } from "./AppStateProvider";

type TrackChoice = "calm" | "phonk";

const TRACK_SRCS: Record<TrackChoice, string> = {
  calm: "/audio/calm.mp3",
  phonk: "/audio/phonk.mp3",
};

const STORAGE_TRACK_KEY = "solvenation_music_track";
const STORAGE_VOLUME_KEY = "solvenation_music_volume";
const FADE_MS = 600;

function isPaymentOrSeriousRoute(pathname: string): boolean {
  return (
    pathname.startsWith("/funder") ||
    pathname.startsWith("/builder") ||
    pathname.startsWith("/checker") ||
    pathname.startsWith("/account")
  );
}

export function BackgroundMusicControl() {
  const pathname = usePathname();
  const { isSensitivePage } = useAppState();

  const [open, setOpen] = useState(false);
  const [track, setTrack] = useState<TrackChoice>("calm");
  const [volume, setVolume] = useState<number>(0.25); // default 25%
  const [wantPlaying, setWantPlaying] = useState(false); // always OFF by default
  const [isActuallyPlaying, setIsActuallyPlaying] = useState(false);
  const [missingAudioMsg, setMissingAudioMsg] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fadeRafRef = useRef<number | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const pausedForPage = isSensitivePage || isPaymentOrSeriousRoute(pathname);

  // Hydrate remembered track & volume preference (NEVER autoplays)
  useEffect(() => {
    try {
      const savedTrack = window.localStorage.getItem(STORAGE_TRACK_KEY);
      if (savedTrack === "calm" || savedTrack === "phonk") {
        setTrack(savedTrack);
      }
      const savedVol = window.localStorage.getItem(STORAGE_VOLUME_KEY);
      if (savedVol !== null) {
        const parsed = Number(savedVol);
        if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 1) {
          setVolume(parsed);
        }
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  // Close popover on Escape or outside click
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (
        popoverRef.current &&
        e.target instanceof Node &&
        !popoverRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  const fadeTo = useCallback(
    (audio: HTMLAudioElement, targetVol: number, onDone?: () => void) => {
      if (fadeRafRef.current !== null) {
        cancelAnimationFrame(fadeRafRef.current);
        fadeRafRef.current = null;
      }
      const startVol = audio.volume;
      const startTime = performance.now();

      const tick = (now: number) => {
        const progress = Math.min(1, (now - startTime) / FADE_MS);
        audio.volume = Math.max(
          0,
          Math.min(1, startVol + (targetVol - startVol) * progress),
        );
        if (progress < 1) {
          fadeRafRef.current = requestAnimationFrame(tick);
        } else {
          fadeRafRef.current = null;
          onDone?.();
        }
      };

      fadeRafRef.current = requestAnimationFrame(tick);
    },
    [],
  );

  const ensureAudio = useCallback(() => {
    if (!audioRef.current) {
      const el = new Audio();
      el.loop = true;
      el.preload = "none";
      el.volume = 0;
      audioRef.current = el;
    }
    return audioRef.current;
  }, []);

  const startPlayback = useCallback(
    async (selectedTrack: TrackChoice, targetVol: number) => {
      const audio = ensureAudio();
      const desiredSrc = TRACK_SRCS[selectedTrack];
      if (!audio.src.endsWith(desiredSrc)) {
        audio.src = desiredSrc;
        audio.load();
      }
      setMissingAudioMsg(null);
      try {
        audio.volume = 0;
        await audio.play();
        setIsActuallyPlaying(true);
        fadeTo(audio, targetVol);
      } catch {
        setIsActuallyPlaying(false);
        setWantPlaying(false);
        setMissingAudioMsg(
          `Add ${selectedTrack}.mp3 to /public/audio to play this track.`,
        );
      }
    },
    [ensureAudio, fadeTo],
  );

  const stopPlayback = useCallback(
    (keepIntent = false) => {
      const audio = audioRef.current;
      if (!keepIntent) setWantPlaying(false);
      if (!audio) {
        setIsActuallyPlaying(false);
        return;
      }
      fadeTo(audio, 0, () => {
        audio.pause();
        setIsActuallyPlaying(false);
      });
    },
    [fadeTo],
  );

  // Auto-pause on sensitive / payment pages, and resume when leaving them
  useEffect(() => {
    if (!wantPlaying) return;
    if (pausedForPage) {
      stopPlayback(true);
    } else if (!document.hidden) {
      void startPlayback(track, volume);
    }
  }, [pausedForPage, wantPlaying, track, volume, startPlayback, stopPlayback]);

  // Pause when browser tab is hidden; resume when visible again
  useEffect(() => {
    const onVisibility = () => {
      if (!wantPlaying || pausedForPage) return;
      if (document.hidden) {
        stopPlayback(true);
      } else {
        void startPlayback(track, volume);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [wantPlaying, pausedForPage, track, volume, startPlayback, stopPlayback]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (fadeRafRef.current !== null) cancelAnimationFrame(fadeRafRef.current);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const handleSelectTrack = (next: TrackChoice) => {
    setTrack(next);
    try {
      window.localStorage.setItem(STORAGE_TRACK_KEY, next);
    } catch {
      // Ignore storage access errors
    }
    setWantPlaying(true);
    if (!pausedForPage) {
      void startPlayback(next, volume);
    }
  };

  const handleVolumeChange = (nextVol: number) => {
    setVolume(nextVol);
    try {
      window.localStorage.setItem(STORAGE_VOLUME_KEY, String(nextVol));
    } catch {
      // Ignore storage access errors
    }
    if (audioRef.current && isActuallyPlaying) {
      audioRef.current.volume = nextVol;
    }
  };

  return (
    <div ref={popoverRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-pressed={wantPlaying}
        aria-label={
          wantPlaying
            ? pausedForPage
              ? "Background music paused on this page"
              : `Background music playing (${track})`
            : "Background music off — open music controls"
        }
        title={
          wantPlaying && pausedForPage
            ? "Music paused on this page"
            : "Background music"
        }
        className={[
          "inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold transition-colors cursor-pointer",
          wantPlaying && !pausedForPage
            ? "border-primary bg-primary-tint text-primary"
            : "border-border bg-surface text-text-2 hover:text-text",
        ].join(" ")}
      >
        {/* Speaker icon */}
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
          {wantPlaying && !pausedForPage ? (
            <path d="M15.5 8.5a5 5 0 0 1 0 7" />
          ) : (
            <line x1="22" y1="9" x2="16" y2="15" />
          )}
        </svg>

        {/* Equalizer bars (transform only; static when paused or reduced-motion) */}
        <span
          aria-hidden="true"
          className="inline-flex h-3 items-end gap-[2px]"
        >
          <span
            className={[
              "block w-[2px] rounded-full bg-current",
              isActuallyPlaying ? "eq-bar h-3" : "h-1.5 opacity-55",
            ].join(" ")}
          />
          <span
            className={[
              "block w-[2px] rounded-full bg-current",
              isActuallyPlaying ? "eq-bar eq-bar-2 h-3" : "h-2.5 opacity-55",
            ].join(" ")}
          />
          <span
            className={[
              "block w-[2px] rounded-full bg-current",
              isActuallyPlaying ? "eq-bar eq-bar-3 h-3" : "h-2 opacity-55",
            ].join(" ")}
          />
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Background music controls"
          className="absolute right-0 mt-2 w-64 rounded-2xl border border-border-strong bg-surface p-4 z-50 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-text">
              Background music
            </span>
            <button
              type="button"
              onClick={() => stopPlayback(false)}
              aria-pressed={!wantPlaying}
              className={[
                "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold cursor-pointer",
                !wantPlaying
                  ? "border-primary bg-primary-tint text-primary"
                  : "border-border bg-bg text-text-2 hover:text-text",
              ].join(" ")}
            >
              Off
            </button>
          </div>

          {pausedForPage && wantPlaying && (
            <p className="rounded-xl border border-border bg-sunken px-3 py-2 text-xs text-text-2">
              Music paused on this page
            </p>
          )}

          {missingAudioMsg && (
            <p className="rounded-xl border border-money bg-money-tint px-3 py-2 text-xs text-money">
              {missingAudioMsg}
            </p>
          )}

          {/* Track choice */}
          <div className="grid grid-cols-2 gap-2">
            {(["calm", "phonk"] as const).map((choice) => {
              const active = wantPlaying && track === choice;
              return (
                <button
                  key={choice}
                  type="button"
                  onClick={() => handleSelectTrack(choice)}
                  aria-pressed={active}
                  className={[
                    "rounded-xl border px-3 py-2 text-xs font-semibold capitalize cursor-pointer",
                    active
                      ? "border-primary bg-primary text-on-primary"
                      : "border-border bg-bg text-text hover:bg-sunken",
                  ].join(" ")}
                >
                  {choice}
                </button>
              );
            })}
          </div>

          {/* Volume slider */}
          <label className="block space-y-1">
            <div className="flex items-center justify-between text-xs text-text-2">
              <span>Volume</span>
              <span className="font-semibold text-text">
                {Math.round(volume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(volume * 100)}
              onChange={(e) => handleVolumeChange(Number(e.target.value) / 100)}
              className="w-full accent-primary cursor-pointer"
            />
          </label>

          <div className="flex items-center justify-between border-t border-border pt-2.5 text-[11px] text-text-2">
            <span>Off by default · Loops gently</span>
            <Link
              href="/credits"
              onClick={() => setOpen(false)}
              className="font-semibold text-primary underline underline-offset-2 hover:text-primary-hover"
            >
              Credits
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
