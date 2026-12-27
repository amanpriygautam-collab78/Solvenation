import type { Locale } from "@/types";

export const LOCALES: { code: Locale; label: string; name: string }[] = [
  { code: "en", label: "EN", name: "English" },
  { code: "hi", label: "HI", name: "हिन्दी" },
  { code: "mr", label: "MR", name: "मराठी" },
];

const EN = {
  "nav.problems": "Problems",
  "nav.jobs": "Local jobs",
  "nav.fixed": "Fixed",
  "nav.community": "Community",
  "nav.howItWorks": "How it works",
  "nav.about": "About",
  "nav.suggest": "Suggest a problem",
  "nav.signIn": "Sign in",
  "nav.join": "Join",
  "nav.myWork": "My work",
  "nav.myFunding": "My funding",
  "nav.checkQueue": "Check queue",
  "hero.tagline": "Spot it. Fix it. Prove it.",
  "hero.headlineStart": "Real local problems, ",
  "hero.headlineAccent": "fixed",
  "hero.headlineEnd": " with open software.",
  "hero.subtitle":
    "A public notice board of real Indian local problems that software can help fix. Every card is backed by public sources and checked by a person.",
  "hero.ctaBrowse": "Browse live problems",
  "hero.ctaSuggest": "Suggest a problem",
  "hero.liveCountLabel": "verified problems on the board right now",
  "section.featuredTitle": "Latest from public sources",
  "section.featuredSubtitle":
    "The most recent problems checked by a person and published from public sources.",
  "section.howTitle": "How it works",
  "section.trustTitle": "Why you can trust it",
  "footer.liveNote":
    "Live from public sources. Cards are written by AI; some have been checked by a person.",
  "footer.replaySplash": "Replay splash",
  "footer.tagline": "Spot it. Fix it. Prove it.",
} as const;

export type TranslationKey = keyof typeof EN;

const HI: Partial<Record<TranslationKey, string>> = {
  "nav.problems": "समस्याएँ",
  "nav.jobs": "स्थानीय नौकरियाँ",
  "nav.fixed": "हल हो चुकी",
  "nav.community": "समुदाय",
  "nav.howItWorks": "कैसे काम करता है",
  "nav.about": "हमारे बारे में",
  "nav.suggest": "समस्या सुझाएँ",
  "nav.signIn": "साइन इन",
  "nav.join": "जुड़ें",
  "hero.tagline": "पहचानें। सुलझाएँ। साबित करें।",
  "hero.headlineStart": "असली स्थानीय समस्याएँ, जिन्हें सॉफ्टवेयर से ",
  "hero.headlineAccent": "सुलझाया",
  "hero.headlineEnd": " जा सकता है।",
  "hero.ctaBrowse": "समस्याएँ देखें",
  "hero.ctaSuggest": "समस्या सुझाएँ",
  "hero.liveCountLabel": "सत्यापित समस्याएँ अभी बोर्ड पर",
  "section.featuredTitle": "सार्वजनिक स्रोतों से नवीनतम",
  "section.howTitle": "यह कैसे काम करता है",
  "section.trustTitle": "आप इस पर भरोसा क्यों कर सकते हैं",
  "footer.replaySplash": "स्प्लैश फिर से देखें",
};

const MR: Partial<Record<TranslationKey, string>> = {
  "nav.problems": "समस्या",
  "nav.jobs": "स्थानिक नोकऱ्या",
  "nav.fixed": "सोडवलेल्या",
  "nav.community": "समुदाय",
  "nav.howItWorks": "हे कसे चालते",
  "nav.about": "आमच्याबद्दल",
  "nav.suggest": "समस्या सुचवा",
  "nav.signIn": "साइन इन",
  "nav.join": "सहभागी व्हा",
  "hero.tagline": "ओळखा. सोडवा. सिद्ध करा.",
  "hero.headlineStart": "खऱ्या स्थानिक समस्या, ज्या सॉफ्टवेअरने ",
  "hero.headlineAccent": "सोडवता",
  "hero.headlineEnd": " येतात.",
  "hero.ctaBrowse": "समस्या पहा",
  "hero.ctaSuggest": "समस्या सुचवा",
  "hero.liveCountLabel": "पडताळलेल्या समस्या सध्या फलकावर",
  "section.featuredTitle": "सार्वजनिक स्रोतांमधील नवीनतम",
  "section.howTitle": "हे कसे चालते",
  "section.trustTitle": "यावर विश्वास का ठेवावा",
  "footer.replaySplash": "स्प्लैश पुन्हा पहा",
};

const DICTIONARIES: Record<Locale, Partial<Record<TranslationKey, string>>> = {
  en: EN,
  hi: HI,
  mr: MR,
};

export function translate(locale: Locale, key: TranslationKey): string {
  return DICTIONARIES[locale][key] ?? EN[key];
}
