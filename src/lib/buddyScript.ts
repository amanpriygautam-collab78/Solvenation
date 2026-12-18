import type { BuddyContext, BuddyReply } from "@/types";

export const DEFAULT_CHIPS = [
  "How does Solvenation work?",
  "How do I take a problem up?",
  "How do I fund a fix?",
  "What counts as fixed?",
  "Find problems in my city",
  "Talk to a person",
];

export function getBuddyGreeting(context: BuddyContext): BuddyReply {
  const isProblemPage = Boolean(context.problemId);
  const chips = isProblemPage
    ? [
        "Explain this problem simply",
        "How do I take a problem up?",
        "How do I fund a fix?",
        "What counts as fixed?",
        "Talk to a person",
      ]
    : [
        "How does Solvenation work?",
        "How do I take a problem up?",
        "How do I fund a fix?",
        "Find problems in my city",
        "Talk to a person",
      ];

  return {
    text: "Hi neighbour! I'm Buddy, your helper on Solvenation. Every card on this board comes from real public sources and is checked by a person. Ask me anything!",
    chips,
  };
}

interface Intent {
  keywords: string[];
  reply: (ctx: BuddyContext) => BuddyReply;
}

const INTENTS: Intent[] = [
  {
    keywords: ["explain this problem", "simply", "this problem", "summary"],
    reply: (ctx) => {
      if (ctx.problemTitle && ctx.problemSummary) {
        return {
          text: `In plain words: "${ctx.problemTitle}" — ${ctx.problemSummary}${
            ctx.problemOneLineIdea
              ? ` One idea that could help: ${ctx.problemOneLineIdea}.`
              : ""
          }`,
          chips: [
            "How do I take a problem up?",
            "How do I fund a fix?",
            "What counts as fixed?",
          ],
        };
      }
      return {
        text: "Open any problem from the board and ask me again — I'll break down that specific problem in plain language for you.",
        chips: ["Find problems in my city", "How does Solvenation work?"],
        actions: [{ type: "navigate", label: "Browse problems", href: "/problems" }],
      };
    },
  },
  {
    keywords: [
      "legal",
      "lawyer",
      "tax",
      "invest",
      "financial advice",
      "dispute",
      "disagreement",
      "refund",
    ],
    reply: () => ({
      text: "I can't give legal or financial advice. If you spotted a mistake on a card or want to reach the team, use the Report a mistake link on the problem page or Suggest a problem.",
      chips: ["How does Solvenation work?", "Talk to a person"],
      actions: [
        { type: "navigate", label: "Talk to a person", href: "/suggest" },
      ],
    }),
  },
  {
    keywords: ["how does solvenation", "how it works", "what is solvenation"],
    reply: () => ({
      text: "Solvenation is a public notice board of real local problems in India that software can help fix. Every card links to real public sources and is checked by a person before publishing. Builder applications and funding are coming soon.",
      chips: [
        "How do I take a problem up?",
        "How do I fund a fix?",
        "What counts as fixed?",
      ],
      actions: [
        { type: "navigate", label: "Browse problems", href: "/problems" },
      ],
    }),
  },
  {
    keywords: ["take a problem", "take this up", "apply", "builder", "claim"],
    reply: () => ({
      text: "Builder claims and applications are coming soon. For now, you can browse live problems from public sources, check the original links, and see what software could be built.",
      chips: [
        "What counts as fixed?",
        "Find problems in my city",
        "How does Solvenation work?",
      ],
      actions: [
        { type: "navigate", label: "Browse problems", href: "/problems" },
      ],
    }),
  },
  {
    keywords: ["fund", "funder", "pay", "money", "held safely", "site fee", "fee"],
    reply: () => ({
      text: "Funding is coming soon — we do not collect money or show placeholder funding amounts yet. When funding opens, money will be held safely and released step by step only when work is approved.",
      chips: ["What counts as fixed?", "Talk to a person"],
      actions: [
        { type: "navigate", label: "Browse problems", href: "/problems" },
      ],
    }),
  },
  {
    keywords: ["what counts as fixed", "checklist", "proven", "fixed"],
    reply: () => ({
      text: "Every problem lists a 3-item 'What counts as fixed' checklist. We also re-check published problems regularly so anything solved independently elsewhere is marked 'Fixed by others' with public proof.",
      chips: ["How does Solvenation work?", "Find problems in my city"],
      actions: [
        { type: "navigate", label: "Browse problems", href: "/problems" },
      ],
    }),
  },
  {
    keywords: ["city", "near me", "find problems"],
    reply: (ctx) => ({
      text: ctx.city
        ? `You can filter the live board for ${ctx.city}, or search by topic and status on the Problems page.`
        : "Head to the Problems page and use the search box, location filter, or topic chips to find issues near you.",
      chips: ["How does Solvenation work?", "Talk to a person"],
      actions: [
        {
          type: "navigate",
          label: ctx.city ? `Problems in ${ctx.city}` : "Browse all problems",
          href: ctx.city
            ? `/problems?city=${encodeURIComponent(ctx.city)}`
            : "/problems",
        },
      ],
    }),
  },
  {
    keywords: ["talk to a person", "human", "contact", "help", "support", "suggest"],
    reply: () => ({
      text: "Want to share a real local problem or reach our team? Use the Suggest a problem form — a person reviews every submission.",
      chips: ["How does Solvenation work?", "Find problems in my city"],
      actions: [
        { type: "navigate", label: "Suggest a problem", href: "/suggest" },
      ],
    }),
  },
];

export function runBuddyScript(
  message: string,
  context: BuddyContext,
): BuddyReply {
  const normalized = message.trim().toLowerCase();

  for (const intent of INTENTS) {
    if (intent.keywords.some((kw) => normalized.includes(kw))) {
      return intent.reply(context);
    }
  }

  return {
    text: "I'm still learning. Try one of these:",
    chips: context.problemId
      ? [
          "Explain this problem simply",
          "How do I take a problem up?",
          "How do I fund a fix?",
          "What counts as fixed?",
          "Talk to a person",
        ]
      : DEFAULT_CHIPS.slice(0, 5),
  };
}
