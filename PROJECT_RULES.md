PROJECT: Solvenation (frontend only)
Tagline: "Spot it. Fix it. Prove it."

WHAT IT IS
A public notice board of real local problems that software can fix. Problems come from news, tenders, citizen complaints and job posts. Local builders take a problem up, funders pay for it, the site holds the money safely and releases it step by step as work is approved, and keeps a 15% site fee.

SCOPE
Frontend only. No backend, no database, no real auth, no real payments, no scraping, no external API calls. Two friends will build the data fetchers later, so ALL data access goes through one data layer in /lib/api.ts (async functions such as getProblems(filters), getProblem(id), getBuilder(id), getFunder(id), getFixedList(), getAdminQueues(), getCityBoard(), getProblemOfTheWeek()). Components never import mock files directly. Types live in /types and mirror a real database: Problem, Source, StatusEvent, Brief, Step, Builder, Funder, Checker, Fixed, Payment, Badge.

STACK
Next.js (App Router) + TypeScript + Tailwind CSS. next/font for fonts. Framer Motion allowed. State with React context or Zustand. No UI kit that overrides the design.

DESIGN: fun, friendly, premium
Think "community sticker board", not government portal. Warm paper neutrals and serif headlines give the premium base; playful colour, shape, motion and rewards give the fun.
- Fonts: Fraunces (headlines), Inter (body and UI). Body text at least 16px.
- Shapes: 16px card radius, pill buttons and tags, chunky buttons with a hard 3px bottom edge in a darker shade that presses down on click, a subtle +-1 degree tilt on a few hero cards and stickers (never on text-heavy pages), a hand-drawn wavy underline on key headline words, flat pastel blob shapes behind sections.
- Flat colours only. No gradients, glassmorphism, glowing orbs, stock photos, robot or sparkle icons. No shadows except the hard sticker edge.
- Illustration: simple flat SVG spot illustrations in the palette (bus stop, water tap, phone with chat bubble, hospital sign, notice board), all in one consistent style. These are placeholders for a human illustrator later.
- Mascot: "Buddy", a small flat neem-leaf character (the logo leaf with two dot eyes, a small smile and a tiny two-leaf sprout at the tip). Moods: wave, cheer, sleepy, confused. Used on the home page, empty states, 404 and success screens. Never on serious screens.

PALETTE (CSS variables and Tailwind tokens; never hard-code hex in components)
Light: bg #F4F0E7, surface #FBF9F4, sunken #ECE6D9, border #DCD5C7, border-strong #C4BBA8, text #1B1A17, text-2 #5E5A50, text-3 #6F6A5E, primary #2E5E4E, primary-hover #244C3F, primary-tint #E1EAE2, on-primary #F4F0E7, money #A84A2A, money-tint #F1DDD2, sun #D8A33C (logo sun only).
Dark: bg #121411, surface #1A1D19, raised #232721, sunken #0E100D, border #2E332B, border-strong #434A3F, text #F1EDE3, text-2 #B8B2A3, text-3 #8F8A7C, primary #8FBFA9, primary-hover #A6D0BC, primary-tint #1F2E27, on-primary #121411, money #E07B58, money-tint #33211A, sun #D8A33C.
Sticker colours (always FILLS with dark text on top, never text on paper):
Light: marigold #F2B33D, hibiscus #E85D75, lime #B9D86B, sky #A9D3E8, lavender #CDB9E8, peach #F8CBB0, on-sticker #1B1A17.
Dark: marigold #E5A732, hibiscus #F07A8F, lime #A8C95A, sky #8FC0D8, lavender #B8A2DA, peach #EBB596, on-sticker #121411.
Rules: never pure white or pure black. Cards use the surface colour, a 1px border, and no heavy shadow. Money colour is only for funding, amounts and urgency. Every text and background pair must meet WCAG AA (4.5:1 for body text); report any that do not.

TOPICS AND THEIR STICKER COLOURS
Health = sky, Farming = lime, Education = lavender, Small business = marigold, City services = peach, Safety and transparency = hibiscus.

STATUS PILLS (never rely on colour alone: icon + label)
Spotted: neutral sunken fill. Many are facing this: marigold fill. Funded: money-tint fill with money text. In progress: primary-tint with primary text. Fixed: primary fill with on-primary text (the strongest pill). Reopened: money outline, no fill.

LOGO
A neem leaf whose veins end in dots (people), inside an open ring, with a sun in the ring's gap. Wordmark: "Sol" in text colour, "venation" in primary (Fraunces). Keep it as a reusable <Logo /> component with variants: mark, lockup, stamp (double ring, "SOLVENATION" on the top arc, "FIXED & PROVEN" on the bottom arc, leaf in the centre, a tick, and two sun-coloured dots at 3 and 9 o'clock); light and dark. Exact geometry is in Prompt 1.

VOICE
A friendly neighbour who gets things done. Short, warm, plain. Examples: "Take this up", "Step done. Nice work.", "Fixed. Someone's day just got easier.", "Nothing here yet. Be the first to spot one?", "This page wandered off. Let's get you back."

PLAIN LANGUAGE (no jargon anywhere in the UI)
builder (not solver), funder (not sponsor), local checker (not verifier), step (not milestone), "held safely until the work is approved" (not escrow), site fee (not commission), "Take this up" (not claim), payment to builder (not payout).
Statuses: Spotted, Many are facing this, Funded, In progress, Fixed, Reopened.
Buttons are verbs: "Fund this problem", "Take this up", "Approve step", "Ask for changes", "Yes, this is real".

ROLES (dev-only role switcher, no real login)
Visitor, Builder, Funder, Local checker, Admin. One account can hold several roles. Nobody can check or approve their own work.

RULES OF THE SITE (show in the UI)
- Free: headline, summary, city, status, sources, "Who pays?", and "What could be built" in ONE line.
- Unlocks when a builder takes the problem up: the full plan, local notes, funder contact.
- A builder gets 30 days; the claim expires without progress and the problem returns to the list.
- Work is paid in steps; the last 20-30% is held until the software has run 30 days with real users.
- Every problem shows "What counts as fixed", a short checklist agreed before work starts.
- Site fee 15%, shown in every payment breakdown. Currency INR with Indian number formatting.

GAME TOUCHES (driven only by verified outcomes: approved steps and confirmed fixes; never by clicks, posts or money given)
- Builder levels: Sprout (0 fixed), Sapling (1), Tree (3), Grove (6). The profile leaf gains veins with each level.
- Badges: First Fix, Local Hero (3 fixes in one city), Quick Responder (funder who approves steps fast), Sharp Eye (checker with accurate checks).
- City board of fixes this month, funder thank-you wall, Problem of the week, activity streak for builders ("3 weeks of updates in a row").
- "Me too" uses sticker reactions. Never rank people by money given.

DELIGHT AND MOTION
Confetti (flat paper-coloured shapes) when a step is approved or a problem is Fixed; buttons squish on click; cards lift 2px on hover; count-ups for numbers; the logo leaf grows a vein on fund or fix; progress bars fill with a small bounce; animated status timeline. Animate only transform and opacity (SVG stroke drawing is the one exception). prefers-reduced-motion removes confetti and all movement and replaces it with a simple colour change. No parallax, no scroll-jacking.

SERIOUS ZONES (calm tone, no Buddy, no confetti, no jokes, no tilt)
The text of problems about health, safety or crime; all money and payment screens; disagreements, refunds and reports; legal and privacy pages. Fun lives in the chrome and rewards, not in the content of serious problems.

SAMPLE DATA RULE
Every problem must be fixable mainly by software (website, app, WhatsApp or SMS bot, dashboard, AI tool, automation). NO physical builds (tankers, bridges, roads, hospitals). All sources and names are fictional ("Sample News Daily", example.com links). A "Sample data" badge shows in the footer, and every data file starts with a comment saying it is placeholder content.

ACCESSIBILITY
WCAG AA contrast, visible focus states, keyboard navigation, semantic HTML, labelled fields, alt text on meaningful graphics.

WORKFLOW
Do only the current phase. Run the app, fix errors, list what was built and what was left out, then STOP and wait for my review.

BUDDY (updated)
Buddy is the leaf mascot, and also the site's help chatbot (scripted for now) and a physics toy.
- Physics uses a real engine (Matter.js), not CSS tricks. Buddy can be grabbed, dragged, swung, thrown and bashed against the screen edges, and shows an expression for each.
- Click opens the chat; dragging plays with Buddy. Expressions are cute, never violent: no blood, no anger beyond a small grumpy face, no sparkles.
- After many hits in a short time Buddy "needs a moment" and recovers.
- On Serious Zone pages Buddy collapses to a small still chat button with a calm face: no physics, no expressions beyond a neutral smile, no sound.
- Sound is off by default. Physics, sound and visibility can be switched off in Settings and the footer.
- prefers-reduced-motion: no physics, static Buddy, chat works normally.
- Chat goes through one function askBuddy(message, context) in /lib/api.ts. The mock version is scripted; later it calls a real model without any UI change. Buddy gives no legal or financial advice.

SELECTION AND CONTACT RULES
- Funded problems above ₹25,000 open a 7-day application window. Smaller problems, or ones without a funder, keep quick "Take this up" (first come, 30 days).
- Applicants see a proposal pack (free info, budget, deadline, what counts as fixed). The full plan and local notes unlock only for the picked builder.
- Official public institutional contacts for the office or organisation facing a problem may be shown, always with their official source link and verified date. Private individuals' contact details (residents, victims, complainants, builders, funders) are never shown on the site; people talk through in-site messages and real contacts are shared only if both agree after the pick. Nobody pays to see anything.
- Never show "India" as a city and never fill topic or location with a default; unknown = "Not specified in sources".