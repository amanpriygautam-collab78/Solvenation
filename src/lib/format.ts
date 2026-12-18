import type { Topic } from "@/types";

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat("en-IN");

export function formatInr(amount: number): string {
  return inrFormatter.format(amount);
}

export function formatIndianNumber(value: number): string {
  return numberFormatter.format(value);
}

export function getTopicStickerClass(topic: Topic): string {
  switch (topic) {
    case "Health":
      return "bg-sticker-sky text-on-sticker";
    case "Farming":
      return "bg-sticker-lime text-on-sticker";
    case "Education":
      return "bg-sticker-lavender text-on-sticker";
    case "Small business":
      return "bg-sticker-marigold text-on-sticker";
    case "City services":
      return "bg-sticker-peach text-on-sticker";
    case "Safety and transparency":
      return "bg-sticker-hibiscus text-on-sticker";
  }
}
