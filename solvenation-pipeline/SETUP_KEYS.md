# Solvenation Pipeline — API Keys Setup Guide

All keys live **ONLY** inside `solvenation-pipeline/.env` (never in the Next.js frontend, never in browser requests, and never committed to Git — `.env` is in `.gitignore`).

> **Important privacy note:** Free-tier AI prompts on Google AI Studio and OpenRouter free models may be logged or used by the provider to improve their models. The pipeline automatically redacts emails, phone numbers, and handles before sending text, and **only public text** is ever sent.

---

## 1. Google Gemini API Key (Main Writer + Fast Triage)

1. Go to **Google AI Studio**: https://aistudio.google.com/
2. Sign in with your Google account.
3. Click **Get API key** in the left sidebar, then click **Create API key**.
4. Copy the generated key.
5. Open `solvenation-pipeline/.env` (copy `.env.example` to `.env` if it does not exist yet) and paste it on:
   ```env
   GEMINI_API_KEY=your_key_here
   ```
6. **Free-tier limits:** Shown live in Google AI Studio -> *Usage & Limits* (typically ~10–15 requests/minute and 250–1,000 requests/day depending on Flash vs Flash-Lite). The pipeline tracks daily quotas in SQLite and leaves items queued when a daily cap is reached.

---

## 2. OpenRouter API Key (Independent Verifier)

1. Go to **OpenRouter**: https://openrouter.ai/
2. Sign in or create a free account.
3. Click your profile menu -> **Keys** -> **Create Key**.
4. Name it `solvenation-verifier` and click **Create**.
5. Copy the key (`sk-or-v1-...`) and paste it into `solvenation-pipeline/.env`:
   ```env
   OPENROUTER_API_KEY=your_key_here
   ```
6. **Free-tier limits:** OpenRouter's free models (`openrouter/free` and `:free` endpoints) allow free daily calls (typically ~50/day without credits, or up to ~200–1,000/day with a small account balance). Every call records the **actual model** returned by OpenRouter; after Phase 7 testing, pin a specific `:free` model in `OPENROUTER_VERIFY_MODEL` and keep `openrouter/free` as a fallback.

---

## 3. Optional Local Ollama (No API Key Needed)

1. Install Ollama from https://ollama.com/
2. Pull a local model: `ollama pull llama3.1:8b`
3. In `solvenation-pipeline/config.yaml`, set `writer_provider: "ollama"` (or `verifier_provider: "ollama"`).

---

## 4. Sources That Need NO API Key

- Google News RSS (India), Indian Outlet RSS (The Hindu, Indian Express, Livemint, Down To Earth), PIB RSS, GDELT Doc 2.0 API, India Software Tenders RSS, SIH / Gov Challenges RSS, World Bank Open Data API, WHO GHO API, PRS India / Sansad RSS.
- **Manual leads only (no API, no scraping, nothing stored):** Reddit, Quora.
- **Manual import only (respecting ToS / CAPTCHAs):** CPPP, GeM, MahaTenders, CPGRAMS, Change.org, LocalCircles, Play Store, App Store, Google Maps.
