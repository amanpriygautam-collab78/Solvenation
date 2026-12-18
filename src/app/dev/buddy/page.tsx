import { notFound } from "next/navigation";
import { DevBuddySandboxClient } from "@/components/DevBuddySandboxClient";

export const metadata = {
  title: "Dev: Buddy Sandbox — Solvenation",
};

export default function DevBuddyPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  return <DevBuddySandboxClient />;
}
