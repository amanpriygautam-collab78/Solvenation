# Local Jobs Module (v1.5)

This module finds job openings in **Mumbai, Thane and Navi Mumbai** and picks the ones with
**work that software could do** (typing data, checking documents, answering the same questions...).
The website shows **only** these jobs, with one line about what could be built.
They can be searched by **area** (Bhandup, Vashi, Thane West...).

```
Adzuna ──┐
Jooble ──┤
JSearch ─┼─► clean ─► find area ─► remove duplicates ─► database ─► find routine work ─► jobs.json ─► website
Company pages ┘                                            ▲                         └► REST API
                                   daily freshness check (hide closed / old jobs)
```

## How it finds work that software could do

The rules are in **`jobs/pipeline/automation.py`**. No AI and no extra API call: the same ad always gives the same answer.

1. **Title:** does it name routine work? ("Data Entry Operator", "Telecaller")
2. **Ad text:** which routine tasks does the ad name? ("MIS reports", "GST filing", "fee reminders")
3. **Never matched:** people who build software, teach, care for people, or do physical work.

Each match gets a level (**most** or **part** of the work looks routine), the kinds of work (11 kinds), and the words from
the ad as proof. The 11 kinds: data entry, back office paperwork, checking documents, bills and accounts, reports,
calls and reminders, answering questions, bookings and front desk, orders and stock, product listings, collecting lists.

**How good is it?** The rules were tested on public Indian job ads from December 2024 that were not used to write them:
of 91 clear matches 87 were right, and the rules found about 8 of 10 routine jobs. Claude (AI) marked the answers, from
the title and skill words only. So it is a good hint, not a proof. Expect some wrong matches, and check a few yourself.

**To change the rules:** edit the words in `automation.py`, then run `python -m jobs export`. All saved jobs are checked
again. No API call is used.

Ads with typical words of work-from-home scams (a registration fee, "no time bound, earn 5000 weekly") are left out.

## Before the website is public: the Adzuna licence

Adzuna allows free listings with its label. But **counts and analysis** ("7 jobs at 6 companies need data entry") need a
licence from Adzuna. Without it, you may only test for up to 14 days
([terms](https://developer.adzuna.com/docs/terms_of_service)). So before you publish, do **one** of these:

- ask Adzuna for the licence: `api-partnerships@adzuna.com`, or
- in `.env`, remove `adzuna` from `AUTOMATION_SOURCES`. Adzuna jobs are then not on the website.

**JSearch** is the best source for this page: its [terms](https://www.openwebninja.com/terms) allow commercial use of the
data inside your own product. They do not say clearly that you may show the jobs on a public page, so ask
`support@openwebninja.com` before the launch. For **Jooble**, ask when you request the key.

## The sources

| Source | Key in `.env` | Free limit | What you get |
|---|---|---|---|
| **Company pages:** Greenhouse, Lever, SmartRecruiters | **none** | No limit | Jobs straight from company career pages (`companies.json`, 26 companies) |
| **JSearch** (RapidAPI) | `RAPIDAPI_KEY` | ~200 calls/month on the free plan | Google for Jobs (LinkedIn, Naukri, Indeed...) |
| **Jooble** | `JOOBLE_API_KEY` | Free key, limited calls | Jobs from Naukri, Shine, WorkIndia etc. |
| **Adzuna** | `ADZUNA_APP_ID` + `ADZUNA_APP_KEY` | 25 test calls in total, then paid | Many jobs, good data |

**The module works without any key:** company pages are free. Keys only add more jobs.
A source without its key is **skipped**. One failing source never stops the others.

**Searches:** the module asks for routine work, because only about 1 in 10 of all job ads is routine office work.
`SEARCH_PHRASES` in `.env` is the list ("data entry", "back office", ...). Every run takes the next 2 phrases in all
3 cities (6 calls per source), so after 7 runs the whole list is done. `SEARCH_PHRASES=all` searches every kind of job.

**Call budget:** every call is counted per source per month (`*_MONTHLY_CALL_LIMIT`). At the limit, that source stops and the
saved jobs stay. The scheduler (`python -m jobs run`) spreads the calls over the month. See `python -m jobs usage`.

**Label (required by the sources):** the website must show each job's `attribution` ("Jobs by Adzuna") on the card. For Adzuna,
at least 116 x 23 pixels and linked. Adzuna's own salary guesses need another label, so the module does not show them.

---

## Set up

### Update from v1.2
Copy the new files over the old ones. Keep your `.env` and `jobs.db`: nothing must be deleted.
The new settings work without a change in `.env`. To change them, copy the lines under
"Jobs with work that software could do" from `.env.example`.

### New set up
```bash
python -m venv .venv                 # then activate it
pip install -r requirements.txt
cp .env.example .env                 # Windows: copy .env.example .env
python -m pytest -q                  # should say: 71 passed
```
Then in `.env`: `SITE_DATA_DIR=../Solvenation/data/live` (both projects side by side).

### Try it with sample jobs (no key needed)
```bash
python -m jobs fetch --sample        # made-up companies, to test the module; the website never shows them
```
The first real fetch removes the sample jobs by itself.

### Get the free keys (put them ONLY in `.env`)
- **JSearch:** sign up at https://rapidapi.com, search **JSearch**, subscribe to the **free Basic plan**, copy your key →
  `RAPIDAPI_KEY=...`. Set `JSEARCH_MONTHLY_CALL_LIMIT` a little below the limit of your plan.
- **Jooble:** ask for a key at https://jooble.org/api/about → `JOOBLE_API_KEY=...`
  (for an India key, also set `JOOBLE_HOST=in.jooble.org`)
- **Adzuna:** `ADZUNA_APP_ID` and `ADZUNA_APP_KEY` (see the licence note above).

### Get real jobs
```bash
python -m jobs fetch                   # all sources with keys
python -m jobs fetch --source jsearch  # or one source only
python -m jobs run                     # keep it running: fetch every 12 hours, freshness check at 03:00
```
Never put keys in chat or in GitHub.

### Company career pages (free, no key)
Add companies to `companies.json`: `jobs.smartrecruiters.com/<board>/` is `"ats": "smartrecruiters"`; an address with `greenhouse.io/<board>` is
`{"name": "...", "ats": "greenhouse", "board": "<board>"}`; with `jobs.lever.co/<board>` it is `"ats": "lever"`.

### Check the areas
`jobs/pipeline/areas.py` is a first draft. Fix pincodes and add missing areas (Kalyan, Dombivli and Bhiwandi are not in it).

---

## Commands

| Command | What it does |
|---|---|
| `python -m jobs fetch` | Fetch from all sources with keys, save, and write `jobs.json` |
| `python -m jobs fetch --source jsearch` | One source only (repeat `--source` for more) |
| `python -m jobs fetch --sample` | Sample jobs. Refused when real jobs are already saved |
| `python -m jobs export` | Check all saved jobs again for routine work, read website reports, write `jobs.json` |
| `python -m jobs usage` | API calls used this month, per source |
| `python -m jobs check` | Freshness check now (`--links` also opens job links) |
| `python -m jobs serve` | API only → http://127.0.0.1:8000 |
| `python -m jobs run` | API + scheduler |
| `python -m jobs stats` | Job counts, sources, duplicates, recent fetches |

## Duplicates
The same job often appears in two sources. The module keeps **one** visible copy
(company career page > Adzuna > JSearch > Jooble; then the newest) and hides the others.
If the visible copy closes, a hidden copy from another source is shown automatically.
The website also puts the same work at the same company into one card ("Also open in: Vashi, Airoli").

## Freshness rules (in `.env`)

| Rule | Default | Result |
|---|---|---|
| Missing from 1–2 full searches | – | possibly closed (shown last, with a note) |
| Missing from 3 full searches | `MISSED_REFRESHES_TO_EXPIRE=3` | expired (hidden) |
| Older than 30 days | `EXPIRE_AFTER_DAYS=30` | expired (company pages: 180 days, because their feed lists only open jobs) |
| 1–2 user reports / 3 reports | `REPORTS_TO_HIDE=3` | possibly closed / expired |
| Dead link (`--links` or `CHECK_LINKS=true`) | off | expired |
| Expired for 30 days | `DELETE_EXPIRED_AFTER_DAYS=30` | deleted |

A job counts as "missing" only when the **same** search (phrase + city) is complete and the job is not in it.
A failed or cut-off fetch never makes jobs look closed.

## Use PostgreSQL / Supabase instead of SQLite
`pip install "psycopg[binary]"`, then `DATABASE_URL=postgresql+psycopg://USER:PASSWORD@HOST:5432/postgres`

## Project layout
```
jobs/
  pipeline/automation.py which work could software do? word lists + points   <- tune this
  pipeline/normalize.py  common job format + duplicates + scam ads
  pipeline/areas.py      area & pincode list + area finder                   <- Aman checks this
  routine.py             routine work of the saved jobs, counts per kind of work
  config.py              settings from .env
  quota.py               monthly call budget per source
  fetchers/
    common.py            searches (phrase x city), HTTP retries, raw backups
    adzuna.py  jooble.py  jsearch.py  ats.py (company pages)
  database.py            tables: jobs, job_reports, api_usage, search_state, fetch_runs
  store.py               save, missed refreshes, duplicate linking
  freshness.py           status rules + link checker
  service.py             one full refresh over all sources
  site_export.py         jobs.json for the website + report queue import
  attribution.py         what each source requires us to show
  api.py                 REST API
  __main__.py            commands + scheduler
tests/                   71 tests (fake servers, no internet; they never touch your .env, jobs.db or website)
sample_data/             sample jobs (made-up companies)
companies.example.json   template for company career feeds
API_CONTRACT.md          the REST API and the jobs.json format
```
