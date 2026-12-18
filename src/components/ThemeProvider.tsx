"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { THEME_STORAGE_KEY } from "@/lib/initScripts";

export type ThemePreference = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";

export interface ThemeTransitionOrigin {
  x: number;
  y: number;
}

interface ThemeContextValue {
  theme: ThemePreference;
  resolvedTheme: ResolvedTheme;
  setTheme: (theme: ThemePreference, origin?: ThemeTransitionOrigin) => void;
}

const STORAGE_KEY = THEME_STORAGE_KEY;

const ThemeContext = createContext<ThemeContextValue | null>(null);

function getSystemTheme(): ResolvedTheme {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function applyThemeToDocument(resolved: ResolvedTheme) {
  const root = document.documentElement;
  root.classList.toggle("dark", resolved === "dark");
  root.dataset.theme = resolved;
  root.style.colorScheme = resolved;
}

/**
 * Generates an organic wavy paint-edge polygon around (cx, cy) with radius r.
 * Uses gentle harmonic wobble so the expanding edge looks like a hand-painted wave.
 */
function buildOrganicPaintPolygon(
  cx: number,
  cy: number,
  radius: number,
  wobbleStrength: number,
  phase: number,
): string {
  const points = 28;
  const coords: string[] = [];
  for (let i = 0; i < points; i++) {
    const angle = (i / points) * Math.PI * 2;
    const wave =
      1 +
      wobbleStrength *
        (0.55 * Math.sin(angle * 5 + phase) +
          0.3 * Math.cos(angle * 8 - phase * 1.4) +
          0.15 * Math.sin(angle * 13 + phase * 0.7));
    const r = radius * wave;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    coords.push(`${px.toFixed(1)}px ${py.toFixed(1)}px`);
  }
  return `polygon(${coords.join(", ")})`;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemePreference>("system");
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>("light");

  // Sync initial preference from localStorage + system media query on mount
  useEffect(() => {
    let initial: ThemePreference = "system";
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored === "light" || stored === "dark" || stored === "system") {
        initial = stored;
      }
    } catch {
      // Ignore storage access errors
    }

    setThemeState(initial);
    const resolved = initial === "system" ? getSystemTheme() : initial;
    setResolvedTheme(resolved);
    applyThemeToDocument(resolved);
  }, []);

  // React to OS theme changes while in "system" mode
  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

    const handleChange = () => {
      if (theme === "system") {
        const nextResolved: ResolvedTheme = mediaQuery.matches
          ? "dark"
          : "light";
        setResolvedTheme(nextResolved);
        applyThemeToDocument(nextResolved);
      }
    };

    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, [theme]);

  const setTheme = useCallback(
    (next: ThemePreference, origin?: ThemeTransitionOrigin) => {
      setThemeState(next);
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Ignore storage access errors
      }

      const nextResolved = next === "system" ? getSystemTheme() : next;
      const changed = nextResolved !== resolvedTheme;

      const commit = () => {
        setResolvedTheme(nextResolved);
        applyThemeToDocument(nextResolved);
      };

      if (!changed || typeof window === "undefined") {
        commit();
        return;
      }

      // Reduced motion: switch instantly
      const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      if (reducedMotion) {
        commit();
        return;
      }

      // View Transitions API paint wave
      const doc = document as Document & {
        startViewTransition?: (cb: () => void) => {
          ready: Promise<void>;
          finished: Promise<void>;
        };
      };

      if (typeof doc.startViewTransition === "function") {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const x = origin?.x ?? vw - 48;
        const y = origin?.y ?? 32;
        const endRadius =
          Math.hypot(Math.max(x, vw - x), Math.max(y, vh - y)) * 1.18;

        const isSmallScreen = vw < 640;

        try {
          document.documentElement.classList.add("paint-theme-transition");
          const transition = doc.startViewTransition(() => {
            commit();
          });

          transition.ready
            .then(() => {
              const keyframes: Keyframe[] = isSmallScreen
                ? [
                    { clipPath: `circle(0px at ${x}px ${y}px)` },
                    { clipPath: `circle(${endRadius}px at ${x}px ${y}px)` },
                  ]
                : [
                    {
                      clipPath: buildOrganicPaintPolygon(x, y, 4, 0.14, 0.4),
                    },
                    {
                      clipPath: buildOrganicPaintPolygon(
                        x,
                        y,
                        endRadius * 0.42,
                        0.12,
                        1.4,
                      ),
                    },
                    {
                      clipPath: buildOrganicPaintPolygon(
                        x,
                        y,
                        endRadius,
                        0.06,
                        2.1,
                      ),
                    },
                  ];

              document.documentElement.animate(keyframes, {
                duration: 900,
                easing: "cubic-bezier(0.42, 0, 0.2, 1)",
                pseudoElement: "::view-transition-new(root)",
              });
            })
            .catch(() => {
              // Ignore animation cancellation
            });

          transition.finished
            .finally(() => {
              document.documentElement.classList.remove(
                "paint-theme-transition",
              );
            });
          return;
        } catch {
          document.documentElement.classList.remove("paint-theme-transition");
        }
      }

      // Fallback for browsers without View Transitions: smooth 300ms fade
      document.documentElement.classList.add("theme-fade-fallback");
      commit();
      window.setTimeout(() => {
        document.documentElement.classList.remove("theme-fade-fallback");
      }, 320);
    },
    [resolvedTheme],
  );

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return ctx;
}
