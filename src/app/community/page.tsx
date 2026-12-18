import { ComingSoonPage } from "@/components/ComingSoonPage";
import { FEATURES } from "@/lib/features";

export const metadata = {
  title: "Community — Solvenation",
  description: "Community board on Solvenation (coming soon).",
};

export default async function CommunityPage() {
  if (!FEATURES.communityPageInNav) {
    return (
      <ComingSoonPage
        title="Community board is coming soon"
        description="City fix boards, builder spotlights, and funder thank-you walls will open once real fixes are shipped and confirmed."
      />
    );
  }

  return (
    <ComingSoonPage
      title="No community records yet"
      description="Check back soon as real fixes are confirmed."
    />
  );
}
