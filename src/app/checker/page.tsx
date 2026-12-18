import { CheckerDashboardClient } from "@/components/CheckerDashboardClient";
import { ComingSoonPage } from "@/components/ComingSoonPage";
import { getCheckers, getProblems } from "@/lib/api";
import { FEATURES } from "@/lib/features";

export const metadata = {
  title: "Local checker — Solvenation",
  description: "Local checker workspace on Solvenation (coming soon).",
};

export default async function CheckerPage() {
  if (!FEATURES.checkerPageInNav) {
    return (
      <ComingSoonPage
        title="Local checker workspace is coming soon"
        description="Public local-checker signups are not live yet. Every problem on the board is currently checked by a person before publishing."
      />
    );
  }

  const [checkers, problems] = await Promise.all([
    getCheckers(),
    getProblems(),
  ]);

  if (!checkers[0]) {
    return (
      <ComingSoonPage
        title="No local checker profile yet"
        description="Local checker profiles will appear here once real checker accounts are live."
      />
    );
  }

  return <CheckerDashboardClient checker={checkers[0]} problems={problems} />;
}
