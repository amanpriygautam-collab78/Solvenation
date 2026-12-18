import type { Metadata } from "next";
import { Fraunces, Inter } from "next/font/google";
import { AppStateProvider } from "@/components/AppStateProvider";
import { SiteShell } from "@/components/SiteShell";
import { ThemeProvider } from "@/components/ThemeProvider";
import { getLastUpdatedAt } from "@/lib/api";
import { splashInitScript, themeInitScript } from "@/lib/initScripts";
import "./globals.css";

export const dynamic = "force-dynamic";

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Solvenation — Spot it. Fix it. Prove it.",
  description:
    "A public notice board of real local problems that software can fix.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const lastUpdatedAt = await getLastUpdatedAt();

  return (
    <html
      lang="en"
      className={`${fraunces.variable} ${inter.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `${themeInitScript}${splashInitScript}`,
          }}
        />
      </head>
      <body className="min-h-dvh bg-bg text-text font-sans antialiased">
        <ThemeProvider>
          <AppStateProvider>
            <SiteShell lastUpdatedAt={lastUpdatedAt}>{children}</SiteShell>
          </AppStateProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
