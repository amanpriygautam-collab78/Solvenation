import { ComingSoonPage } from "@/components/ComingSoonPage";
import { FunderDashboardClient } from "@/components/FunderDashboardClient";
import {
  getApplications,
  getBuilders,
  getFixedList,
  getFunders,
  getMessages,
  getPayments,
  getProblems,
} from "@/lib/api";
import { FEATURES } from "@/lib/features";

export const metadata = {
  title: "Funder dashboard — Solvenation",
  description: "Funder workspace on Solvenation (coming soon).",
};

export default async function FunderDashboardPage() {
  if (!FEATURES.funderPageInNav) {
    return (
      <ComingSoonPage
        title="Funding is coming soon"
        description="Funding and step approvals are not live yet. We do not show placeholder amounts or fake balances."
      />
    );
  }

  const [
    funders,
    problems,
    builders,
    fixedList,
    payments,
    applications,
    messages,
  ] = await Promise.all([
    getFunders(),
    getProblems(),
    getBuilders(),
    getFixedList(),
    getPayments(),
    getApplications(),
    getMessages(),
  ]);

  if (!funders[0]) {
    return (
      <ComingSoonPage
        title="No funder profile yet"
        description="Funder profiles will appear here once real funding is live."
      />
    );
  }

  return (
    <FunderDashboardClient
      funder={funders[0]}
      allFunders={funders}
      problems={problems}
      builders={builders}
      fixedList={fixedList}
      initialPayments={payments}
      initialApplications={applications}
      initialMessages={messages}
    />
  );
}
