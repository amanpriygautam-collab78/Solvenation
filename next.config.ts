import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

export default function nextConfig(phase: string): NextConfig {
  return {
    reactStrictMode: true,
    // The pages read these files at runtime. Without this line, hosts like Vercel leave them out of the build.
    outputFileTracingIncludes: { "/**": ["./data/live/*.json"] },
    // Keep dev server cache separate from production builds so `npm run build`
    // never wipes chunks while `npm run dev` is running.
    distDir: phase === PHASE_DEVELOPMENT_SERVER ? ".next-dev" : ".next",
  };
}
