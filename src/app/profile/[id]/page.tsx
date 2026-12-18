import { notFound } from "next/navigation";
import { PublicProfileClient } from "@/components/PublicProfileClient";
import {
  getBadges,
  getBuilder,
  getBuilders,
  getFixedList,
} from "@/lib/api";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (id === "me") {
    return { title: "Your Public Profile — Solvenation" };
  }
  const builder = await getBuilder(id);
  if (!builder) {
    return { title: "Profile not found — Solvenation" };
  }
  return {
    title: `${builder.name} — Solvenation`,
    description: `${builder.name} (${builder.level}) in ${builder.city} on Solvenation.`,
  };
}

export default async function PublicProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const isCurrentUser = id === "me";

  const [sampleBuilder, allBuilders, allBadges, fixedList] = await Promise.all([
    isCurrentUser ? Promise.resolve(null) : getBuilder(id),
    getBuilders(),
    getBadges(),
    getFixedList(),
  ]);

  if (!isCurrentUser && !sampleBuilder) {
    notFound();
  }

  const completedFixes = sampleBuilder
    ? fixedList.filter((f) => f.builderId === sampleBuilder.id)
    : [];

  return (
    <PublicProfileClient
      isCurrentUser={isCurrentUser}
      sampleBuilder={sampleBuilder}
      allBadges={allBadges}
      completedFixes={completedFixes}
      otherBuilders={allBuilders}
    />
  );
}
