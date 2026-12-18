"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { getTopicStickerClass } from "@/lib/format";
import type {
  AccountRole,
  DemoAccount,
  FunderOrgType,
  Topic,
} from "@/types";
import { useAppState } from "./AppStateProvider";
import { Buddy } from "./Buddy";
import { ConfettiBurst } from "./ConfettiBurst";

const ROLE_CARDS: {
  role: AccountRole;
  heading: string;
  cta: string;
  description: string;
  stickerClass: string;
  tiltClass: string;
}[] = [
  {
    role: "Builder",
    heading: "Builder",
    cta: "I want to fix problems",
    description:
      "Take up a real local problem, unlock the full plan, and get paid step by step as work is approved.",
    stickerClass: "bg-sticker-lime text-on-sticker",
    tiltClass: "md:-rotate-1",
  },
  {
    role: "Funder",
    heading: "Funder",
    cta: "I want to fund a fix",
    description:
      "Back software fixes in your city. Money is held safely and released only when each step is approved.",
    stickerClass: "bg-sticker-marigold text-on-sticker",
    tiltClass: "md:rotate-1",
  },
  {
    role: "Local checker",
    heading: "Local checker",
    cta: "I want to confirm problems in my area",
    description:
      "Verify that spotted problems are real and test finished fixes on the ground in your neighbourhood.",
    stickerClass: "bg-sticker-sky text-on-sticker",
    tiltClass: "md:-rotate-[0.75deg]",
  },
];

const LANGUAGE_OPTIONS = [
  "English",
  "Hindi",
  "Marathi",
  "Odia",
  "Gujarati",
  "Tamil",
  "Kannada",
];

const FUNDER_TYPES: FunderOrgType[] = [
  "NGO",
  "Company",
  "Government office",
  "Group",
];

const ALL_TOPICS: Topic[] = [
  "Health",
  "Farming",
  "Education",
  "Small business",
  "City services",
  "Safety and transparency",
];

export function JoinFlowClient() {
  const searchParams = useSearchParams();
  const { account, saveAccount, showToast } = useAppState();

  const [selectedRole, setSelectedRole] = useState<AccountRole | null>(null);
  const [submitted, setSubmitted] = useState(false);

  // Shared fields
  const [name, setName] = useState("");
  const [city, setCity] = useState("");

  // Builder fields
  const [skillsText, setSkillsText] = useState("");
  const [pastWorkLink, setPastWorkLink] = useState("");
  const [languages, setLanguages] = useState<string[]>(["English"]);
  const [workStyle, setWorkStyle] = useState<"Solo" | "Team">("Solo");

  // Funder fields
  const [orgName, setOrgName] = useState("");
  const [orgType, setOrgType] = useState<FunderOrgType>("NGO");
  const [funderTopics, setFunderTopics] = useState<Topic[]>([]);
  const [contactPerson, setContactPerson] = useState("");

  // Local checker fields
  const [wardOrArea, setWardOrArea] = useState("");
  const [areaKnowledge, setAreaKnowledge] = useState("");

  // Validation errors
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Pre-select role if arriving via ?addRole=Builder|Funder|Local checker
  useEffect(() => {
    const param = searchParams.get("addRole");
    if (
      param === "Builder" ||
      param === "Funder" ||
      param === "Local checker"
    ) {
      setSelectedRole(param);
    }
  }, [searchParams]);

  // Pre-fill existing name & city when adding another role
  useEffect(() => {
    if (account) {
      if (!name) setName(account.name);
      if (!city) setCity(account.city);
    }
  }, [account, name, city]);

  const toggleLanguage = (lang: string) => {
    setLanguages((prev) =>
      prev.includes(lang) ? prev.filter((l) => l !== lang) : [...prev, lang],
    );
    setErrors((prev) => ({ ...prev, languages: "" }));
  };

  const toggleTopic = (topic: Topic) => {
    setFunderTopics((prev) =>
      prev.includes(topic)
        ? prev.filter((t) => t !== topic)
        : [...prev, topic],
    );
    setErrors((prev) => ({ ...prev, funderTopics: "" }));
  };

  const validate = (): boolean => {
    const nextErrors: Record<string, string> = {};

    if (!city.trim()) {
      nextErrors.city = "Please enter your city.";
    }

    if (selectedRole === "Builder") {
      if (!name.trim()) nextErrors.name = "Please enter your name.";
      if (!skillsText.trim()) {
        nextErrors.skillsText = "Add at least one skill (for example: React, SMS bots).";
      }
      if (pastWorkLink.trim()) {
        try {
          const parsed = new URL(pastWorkLink.trim());
          if (!parsed.protocol.startsWith("http")) {
            nextErrors.pastWorkLink = "Start the link with https:// or http://.";
          }
        } catch {
          nextErrors.pastWorkLink = "Please enter a valid web link (for example: https://example.com).";
        }
      }
      if (languages.length === 0) {
        nextErrors.languages = "Pick at least one language you can work in.";
      }
    }

    if (selectedRole === "Funder") {
      if (!orgName.trim()) {
        nextErrors.orgName = "Please enter your name or organisation.";
      }
      if (funderTopics.length === 0) {
        nextErrors.funderTopics = "Pick at least one topic you care about.";
      }
      if (!contactPerson.trim()) {
        nextErrors.contactPerson = "Please enter a contact person's name.";
      }
    }

    if (selectedRole === "Local checker") {
      if (!name.trim()) nextErrors.name = "Please enter your name.";
      if (!wardOrArea.trim()) {
        nextErrors.wardOrArea = "Please enter your ward, locality, or taluka.";
      }
      if (areaKnowledge.trim().length < 12) {
        nextErrors.areaKnowledge =
          "Write a short sentence (at least 12 characters) on how you know this area.";
      }
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRole || !validate()) return;

    const existingRoles = account?.roles ?? [];
    const mergedRoles = existingRoles.includes(selectedRole)
      ? existingRoles
      : [...existingRoles, selectedRole];

    const parsedSkills = skillsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const displayName =
      selectedRole === "Funder"
        ? account?.name || contactPerson.trim() || orgName.trim()
        : name.trim();

    const nextAccount: DemoAccount = {
      id: "me",
      name: displayName,
      city: city.trim(),
      state: account?.state ?? "Maharashtra",
      roles: mergedRoles,
      verificationStatus:
        account?.verificationStatus ??
        (pastWorkLink.trim() ? "Pending" : "Not verified"),
      email: account?.email ?? "member.demo@example.com",
      phone: account?.phone,
      skills:
        selectedRole === "Builder" ? parsedSkills : (account?.skills ?? []),
      pastWorkLink:
        selectedRole === "Builder"
          ? pastWorkLink.trim() || undefined
          : account?.pastWorkLink,
      languages:
        selectedRole === "Builder"
          ? languages
          : (account?.languages ?? ["English"]),
      workStyle:
        selectedRole === "Builder" ? workStyle : account?.workStyle,
      orgName:
        selectedRole === "Funder" ? orgName.trim() : account?.orgName,
      orgType:
        selectedRole === "Funder" ? orgType : account?.orgType,
      funderTopics:
        selectedRole === "Funder" ? funderTopics : account?.funderTopics,
      contactPerson:
        selectedRole === "Funder"
          ? contactPerson.trim()
          : account?.contactPerson,
      wardOrArea:
        selectedRole === "Local checker"
          ? wardOrArea.trim()
          : account?.wardOrArea,
      areaKnowledge:
        selectedRole === "Local checker"
          ? areaKnowledge.trim()
          : account?.areaKnowledge,
      fixedCount: account?.fixedCount ?? 0,
      streakWeeks: account?.streakWeeks ?? 1,
      badges: account?.badges ?? [],
      notifications: account?.notifications ?? {
        stepUpdates: true,
        cityProblems: true,
        weeklySummary: false,
      },
      joinedAt: account?.joinedAt ?? new Date().toISOString().slice(0, 10),
    };

    saveAccount(nextAccount, selectedRole);
    setSubmitted(true);
    showToast(`Demo account ready — switched Dev role to ${selectedRole}.`);
  };

  // =========================================================================
  // SUCCESS SCREEN (Buddy cheering)
  // =========================================================================
  if (submitted && selectedRole) {
    return (
      <section className="relative mx-auto flex max-w-2xl flex-col items-center px-4 py-16 text-center sm:px-6">
        <div className="relative rounded-[16px] border border-border bg-surface px-6 py-10 sm:px-10">
          <ConfettiBurst active />
          <Buddy mood="cheer" size={144} className="mx-auto" />
          <p className="mt-3 inline-flex rounded-full bg-sticker-lime px-3 py-1 text-xs font-bold uppercase tracking-wider text-on-sticker">
            Welcome aboard ({selectedRole})
          </p>
          <h1 className="mt-4 font-serif text-3xl font-normal tracking-tight text-text sm:text-4xl">
            You&rsquo;re in! Nice work.
          </h1>
          <p className="mt-3 text-base leading-relaxed text-text-2">
            Your demo profile is saved in this browser and the header{" "}
            <strong className="font-semibold text-text">Dev role</strong>{" "}
            switcher is now set to{" "}
            <strong className="font-semibold text-text">{selectedRole}</strong>.
            You can add another role anytime from My account.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/profile/me"
              className="btn-chunky rounded-full border border-primary-hover bg-primary px-6 py-3 text-sm font-semibold text-on-primary hover:bg-primary-hover"
            >
              View public profile
            </Link>
            <Link
              href="/account"
              className="rounded-full border border-border bg-bg px-5 py-3 text-sm font-semibold text-text hover:bg-sunken"
            >
              Open My account
            </Link>
            <Link
              href="/problems"
              className="rounded-full border border-border bg-bg px-5 py-3 text-sm font-semibold text-text-2 hover:text-text"
            >
              Browse problems
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-12">
      {/* Header */}
      <div className="max-w-2xl">
        <span className="inline-flex rounded-full border border-border bg-sunken px-3 py-1 text-xs font-semibold text-text-2">
          Demo onboarding &middot; No real account or password needed
        </span>
        <h1 className="mt-4 font-serif text-4xl font-normal tracking-tight text-text sm:text-5xl">
          {account ? "Add a role to your profile" : "Join Solvenation"}
        </h1>
        <p className="mt-2.5 text-base leading-relaxed text-text-2">
          Pick how you want to help first. One account can hold several roles
          later — and nobody can check or approve their own work.
        </p>
      </div>

      {/* Step 1: Three large sticker cards */}
      <div className="mt-8 grid gap-5 md:grid-cols-3">
        {ROLE_CARDS.map((card) => {
          const isSelected = selectedRole === card.role;
          const alreadyHeld = account?.roles.includes(card.role);

          return (
            <button
              key={card.role}
              type="button"
              onClick={() => {
                setSelectedRole(card.role);
                setErrors({});
              }}
              aria-pressed={isSelected}
              className={[
                "flex flex-col overflow-hidden rounded-[16px] border text-left transition-transform duration-200 ease-out hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 cursor-pointer",
                card.tiltClass,
                isSelected
                  ? "border-primary bg-surface ring-2 ring-primary ring-offset-2 ring-offset-bg"
                  : "border-border bg-surface",
              ].join(" ")}
            >
              <div
                className={[
                  "flex items-center justify-between gap-2 px-5 py-3.5",
                  card.stickerClass,
                ].join(" ")}
              >
                <span className="text-sm font-bold uppercase tracking-wider">
                  {card.heading}
                </span>
                {alreadyHeld && (
                  <span className="rounded-full bg-surface px-2 py-0.5 text-[11px] font-bold text-text">
                    Already added
                  </span>
                )}
              </div>
              <div className="flex flex-1 flex-col p-5">
                <p className="font-serif text-xl font-normal leading-snug text-text">
                  &ldquo;{card.cta}&rdquo;
                </p>
                <p className="mt-2 text-sm leading-relaxed text-text-2">
                  {card.description}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Step 2: Short form per role */}
      {selectedRole && (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="mt-10 rounded-[16px] border border-border bg-surface p-6 sm:p-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
            <div>
              <h2 className="font-serif text-2xl font-normal text-text">
                Tell us a little about you ({selectedRole})
              </h2>
              <p className="mt-1 text-sm text-text-2">
                Short and plain. Your phone and email will never appear on your
                public profile.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedRole(null);
                setErrors({});
              }}
              className="text-sm font-medium text-text-2 underline decoration-border-strong underline-offset-4 hover:text-text cursor-pointer"
            >
              Change role
            </button>
          </div>

          <div className="mt-6 space-y-5">
            {/* BUILDER FORM */}
            {selectedRole === "Builder" && (
              <>
                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="builder-name"
                      className="block text-sm font-semibold text-text"
                    >
                      Your name
                    </label>
                    <input
                      id="builder-name"
                      type="text"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        setErrors((prev) => ({ ...prev, name: "" }));
                      }}
                      placeholder="e.g. Meera Kulkarni"
                      aria-invalid={Boolean(errors.name)}
                      className="mt-1.5 w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-base text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
                    />
                    <p className="mt-1 text-xs text-text-2">
                      Shown on your public builder profile and fixed work.
                    </p>
                    {errors.name && (
                      <p role="alert" className="mt-1 text-xs font-semibold text-money">
                        {errors.name}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="builder-city"
                      className="block text-sm font-semibold text-text"
                    >
                      City
                    </label>
                    <input
                      id="builder-city"
                      type="text"
                      value={city}
                      onChange={(e) => {
                        setCity(e.target.value);
                        setErrors((prev) => ({ ...prev, city: "" }));
                      }}
                      placeholder="e.g. Pune"
                      aria-invalid={Boolean(errors.city)}
                      className="mt-1.5 w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-base text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
                    />
                    <p className="mt-1 text-xs text-text-2">
                      Helps match you with nearby problems and local checkers.
                    </p>
                    {errors.city && (
                      <p role="alert" className="mt-1 text-xs font-semibold text-money">
                        {errors.city}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="builder-skills"
                    className="block text-sm font-semibold text-text"
                  >
                    Skills
                  </label>
                  <input
                    id="builder-skills"
                    type="text"
                    value={skillsText}
                    onChange={(e) => {
                      setSkillsText(e.target.value);
                      setErrors((prev) => ({ ...prev, skillsText: "" }));
                    }}
                    placeholder="e.g. Next.js, WhatsApp bots, Marathi UI, OCR"
                    aria-invalid={Boolean(errors.skillsText)}
                    className="mt-1.5 w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-base text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
                  />
                  <p className="mt-1 text-xs text-text-2">
                    Separate skills with commas so funders know what you build.
                  </p>
                  {errors.skillsText && (
                    <p role="alert" className="mt-1 text-xs font-semibold text-money">
                      {errors.skillsText}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="builder-link"
                    className="block text-sm font-semibold text-text"
                  >
                    Past work link (optional)
                  </label>
                  <input
                    id="builder-link"
                    type="url"
                    value={pastWorkLink}
                    onChange={(e) => {
                      setPastWorkLink(e.target.value);
                      setErrors((prev) => ({ ...prev, pastWorkLink: "" }));
                    }}
                    placeholder="https://example.com/your-projects"
                    aria-invalid={Boolean(errors.pastWorkLink)}
                    className="mt-1.5 w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-base text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
                  />
                  <p className="mt-1 text-xs text-text-2">
                    GitHub, portfolio, or one live tool you shipped — speeds up verification.
                  </p>
                  {errors.pastWorkLink && (
                    <p role="alert" className="mt-1 text-xs font-semibold text-money">
                      {errors.pastWorkLink}
                    </p>
                  )}
                </div>

                <div>
                  <span className="block text-sm font-semibold text-text">
                    Languages
                  </span>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {LANGUAGE_OPTIONS.map((lang) => {
                      const active = languages.includes(lang);
                      return (
                        <button
                          key={lang}
                          type="button"
                          onClick={() => toggleLanguage(lang)}
                          aria-pressed={active}
                          className={[
                            "rounded-full border px-3.5 py-1.5 text-sm font-medium cursor-pointer",
                            active
                              ? "border-primary bg-primary-tint text-primary"
                              : "border-border bg-bg text-text-2 hover:text-text",
                          ].join(" ")}
                        >
                          {lang}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-1.5 text-xs text-text-2">
                    Pick the languages you can build interfaces or talk to local users in.
                  </p>
                  {errors.languages && (
                    <p role="alert" className="mt-1 text-xs font-semibold text-money">
                      {errors.languages}
                    </p>
                  )}
                </div>

                <div>
                  <span className="block text-sm font-semibold text-text">
                    Solo or team
                  </span>
                  <div className="mt-2 flex flex-wrap gap-2.5">
                    {(["Solo", "Team"] as const).map((option) => (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setWorkStyle(option)}
                        aria-pressed={workStyle === option}
                        className={[
                          "rounded-full border px-4 py-2 text-sm font-semibold cursor-pointer",
                          workStyle === option
                            ? "border-primary bg-primary text-on-primary"
                            : "border-border bg-bg text-text-2 hover:text-text",
                        ].join(" ")}
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                  <p className="mt-1.5 text-xs text-text-2">
                    Let funders know if you work independently or with a small studio.
                  </p>
                </div>
              </>
            )}

            {/* FUNDER FORM */}
            {selectedRole === "Funder" && (
              <>
                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="funder-org"
                      className="block text-sm font-semibold text-text"
                    >
                      Name or organisation
                    </label>
                    <input
                      id="funder-org"
                      type="text"
                      value={orgName}
                      onChange={(e) => {
                        setOrgName(e.target.value);
                        setErrors((prev) => ({ ...prev, orgName: "" }));
                      }}
                      placeholder="e.g. Seva Care Foundation"
                      aria-invalid={Boolean(errors.orgName)}
                      className="mt-1.5 w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-base text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
                    />
                    <p className="mt-1 text-xs text-text-2">
                      Shown on the thank-you wall when a problem you back is fixed.
                    </p>
                    {errors.orgName && (
                      <p role="alert" className="mt-1 text-xs font-semibold text-money">
                        {errors.orgName}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="funder-type"
                      className="block text-sm font-semibold text-text"
                    >
                      Organisation type
                    </label>
                    <select
                      id="funder-type"
                      value={orgType}
                      onChange={(e) =>
                        setOrgType(e.target.value as FunderOrgType)
                      }
                      className="mt-1.5 w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-base text-text cursor-pointer"
                    >
                      {FUNDER_TYPES.map((ft) => (
                        <option key={ft} value={ft}>
                          {ft}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1 text-xs text-text-2">
                      Helps builders understand who they are partnering with.
                    </p>
                  </div>
                </div>

                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="funder-city"
                      className="block text-sm font-semibold text-text"
                    >
                      City
                    </label>
                    <input
                      id="funder-city"
                      type="text"
                      value={city}
                      onChange={(e) => {
                        setCity(e.target.value);
                        setErrors((prev) => ({ ...prev, city: "" }));
                      }}
                      placeholder="e.g. Mumbai"
                      aria-invalid={Boolean(errors.city)}
                      className="mt-1.5 w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-base text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
                    />
                    <p className="mt-1 text-xs text-text-2">
                      Primary city or region where you fund local tools.
                    </p>
                    {errors.city && (
                      <p role="alert" className="mt-1 text-xs font-semibold text-money">
                        {errors.city}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="funder-contact"
                      className="block text-sm font-semibold text-text"
                    >
                      Contact person
                    </label>
                    <input
                      id="funder-contact"
                      type="text"
                      value={contactPerson}
                      onChange={(e) => {
                        setContactPerson(e.target.value);
                        setErrors((prev) => ({ ...prev, contactPerson: "" }));
                      }}
                      placeholder="e.g. Priya Deshmukh"
                      aria-invalid={Boolean(errors.contactPerson)}
                      className="mt-1.5 w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-base text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
                    />
                    <p className="mt-1 text-xs text-text-2">
                      Shared only with the builder once they take a problem up.
                    </p>
                    {errors.contactPerson && (
                      <p role="alert" className="mt-1 text-xs font-semibold text-money">
                        {errors.contactPerson}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <span className="block text-sm font-semibold text-text">
                    Topics you care about
                  </span>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {ALL_TOPICS.map((t) => {
                      const active = funderTopics.includes(t);
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() => toggleTopic(t)}
                          aria-pressed={active}
                          className={[
                            "rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer",
                            getTopicStickerClass(t),
                            active
                              ? "ring-2 ring-text ring-offset-2 ring-offset-surface"
                              : "opacity-80 hover:opacity-100",
                          ].join(" ")}
                        >
                          {t}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-1.5 text-xs text-text-2">
                    We highlight open problems matching these topics in your city.
                  </p>
                  {errors.funderTopics && (
                    <p role="alert" className="mt-1 text-xs font-semibold text-money">
                      {errors.funderTopics}
                    </p>
                  )}
                </div>
              </>
            )}

            {/* LOCAL CHECKER FORM */}
            {selectedRole === "Local checker" && (
              <>
                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="checker-name"
                      className="block text-sm font-semibold text-text"
                    >
                      Your name
                    </label>
                    <input
                      id="checker-name"
                      type="text"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        setErrors((prev) => ({ ...prev, name: "" }));
                      }}
                      placeholder="e.g. Suresh Patil"
                      aria-invalid={Boolean(errors.name)}
                      className="mt-1.5 w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-base text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
                    />
                    <p className="mt-1 text-xs text-text-2">
                      Shown next to the local checks you sign off on.
                    </p>
                    {errors.name && (
                      <p role="alert" className="mt-1 text-xs font-semibold text-money">
                        {errors.name}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="checker-city"
                      className="block text-sm font-semibold text-text"
                    >
                      City
                    </label>
                    <input
                      id="checker-city"
                      type="text"
                      value={city}
                      onChange={(e) => {
                        setCity(e.target.value);
                        setErrors((prev) => ({ ...prev, city: "" }));
                      }}
                      placeholder="e.g. Nashik"
                      aria-invalid={Boolean(errors.city)}
                      className="mt-1.5 w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-base text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
                    />
                    <p className="mt-1 text-xs text-text-2">
                      Checkers only confirm problems in the city they live in.
                    </p>
                    {errors.city && (
                      <p role="alert" className="mt-1 text-xs font-semibold text-money">
                        {errors.city}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="checker-ward"
                    className="block text-sm font-semibold text-text"
                  >
                    Ward or area
                  </label>
                  <input
                    id="checker-ward"
                    type="text"
                    value={wardOrArea}
                    onChange={(e) => {
                      setWardOrArea(e.target.value);
                      setErrors((prev) => ({ ...prev, wardOrArea: "" }));
                    }}
                    placeholder="e.g. Ward 14, Panchavati"
                    aria-invalid={Boolean(errors.wardOrArea)}
                    className="mt-1.5 w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-base text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
                  />
                  <p className="mt-1 text-xs text-text-2">
                    Your general neighbourhood — never enter your house address.
                  </p>
                  {errors.wardOrArea && (
                    <p role="alert" className="mt-1 text-xs font-semibold text-money">
                      {errors.wardOrArea}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="checker-reason"
                    className="block text-sm font-semibold text-text"
                  >
                    Why do you know this area well?
                  </label>
                  <textarea
                    id="checker-reason"
                    rows={2}
                    value={areaKnowledge}
                    onChange={(e) => {
                      setAreaKnowledge(e.target.value);
                      setErrors((prev) => ({ ...prev, areaKnowledge: "" }));
                    }}
                    placeholder="e.g. Local school teacher here for 12 years and active in ward meetings."
                    aria-invalid={Boolean(errors.areaKnowledge)}
                    className="mt-1.5 w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-base text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
                  />
                  <p className="mt-1 text-xs text-text-2">
                    One plain line that helps neighbours trust your ground checks.
                  </p>
                  {errors.areaKnowledge && (
                    <p role="alert" className="mt-1 text-xs font-semibold text-money">
                      {errors.areaKnowledge}
                    </p>
                  )}
                </div>
              </>
            )}

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-5">
              <p className="text-xs text-text-2">
                Demo only — stored locally in your browser.
              </p>
              <button
                type="submit"
                className="btn-chunky rounded-full border border-primary-hover bg-primary px-7 py-3 text-base font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
              >
                {account ? `Add ${selectedRole} role` : "Create demo profile"}
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
