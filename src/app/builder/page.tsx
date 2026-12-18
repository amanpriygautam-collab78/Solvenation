import { BuilderDashboardClient } from "@/components/BuilderDashboardClient";
import { ComingSoonPage } from "@/components/ComingSoonPage";
import {
  getBadges,
  getBuilders,
  getFixedList,
  getPayments,
  getProblems,
} from "@/lib/api";
import { FEATURES } from "@/lib/features";

export const metadata = {
  title: "Builder dashboard — Solvenation",
  description: "Builder workspace on Solvenation (coming soon).",
};

export default async function BuilderDashboardPage() {
  if (!FEATURES.builderPageInNav) {
    return (
      <ComingSoonPage
        title="Builder workspace is coming soon"
        description="Builder applications and claim tracking are not live yet. For now, browse real problems from public sources on the board."
      />
    );
  }

  const [builders, problems, fixedList, badges, payments] = await Promise.all([
    getBuilders(),
    getProblems(),
    getFixedList(),
    getBadges(),
    getPayments(),
  ]);

  if (!builders[0]) {
    return (
      <ComingSoonPage
        title="No builder profile yet"
        description="Builder profiles will appear here once real accounts are live."
      />
    );
  }

  return (
    <BuilderDashboardClient
      builder={builders[0]}
      problems={problems}
      fixedList={fixedList}
      badges={badges}
      payments={payments}
    />
  );
}
