import { getTopicStickerClass } from "@/lib/format";
import type { Topic } from "@/types";

export function TopicTag({
  topic,
  className = "",
}: {
  topic: Topic;
  className?: string;
}) {
  return (
    <span
      className={[
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold leading-5",
        getTopicStickerClass(topic),
        className,
      ].join(" ")}
    >
      {topic}
    </span>
  );
}
