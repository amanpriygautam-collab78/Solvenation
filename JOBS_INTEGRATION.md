# Local jobs: how the jobs module connects to this site

The jobs module (separate Python project, `jobs-module/`) collects job openings for Mumbai, Thane and
Navi Mumbai from company career pages, JSearch, Jooble and Adzuna. It picks the jobs with **work that software
could do** (typing data, checking documents, answering the same questions...). It works like
`solvenation-pipeline`: **it writes a JSON file into `data/live/`, and the site reads it through `src/lib/api.ts`.**

```
jobs-module  ──writes──►  data/live/jobs.json  ──getJobs()──►  /jobs page
     ▲
     └──reads──  data/live/local_queues/job_reports.json  ◄── "This job is closed" button (/api/job-closed)
```

No extra server, no CORS, no API keys in the website.

## What the page shows

- **Only** jobs with work that software could do. Other jobs are not in the file.
- One card for every kind of routine work, with "7 jobs at 6 companies" and one line "What could be built".
  A click on a card shows only those jobs.
- The same work at the same company is one job card ("Also open in: Vashi, Airoli"), and the kinds of work are mixed.
- Sample jobs are never on the normal page. They show only with `?demo=1` in development.

Each job card says why it is in the list: "Most of this work looks routine", the kind of work, and words from the ad.
The jobs module decides this (rules in `jobs-module/jobs/pipeline/automation.py`), not the website.

## What this change adds

| File | What it does |
|---|---|
| `src/app/jobs/page.tsx` | The **Local jobs** page |
| `src/components/JobsBoardClient.tsx` | Search, filters, counts, grouping of repeats |
| `src/components/JobTaskCards.tsx` | The "Pick a kind of work" cards |
| `src/components/JobCard.tsx` | One job: why it is listed, Apply, "This job is closed", source label |
| `src/app/api/job-closed/route.ts` | "This job is closed" → writes to the local queue (same pattern as `/api/still-a-problem`) |
| `src/lib/api.ts` | `getJobs()` reads `data/live/jobs.json` fresh on every request; never throws |
| `src/types/index.ts` | `Job`, `JobTask`, `JobAutomation`, `JobsData`, `JobCityAreas` types |
| `src/lib/features.ts` | `jobsPageInNav` flag (set to `false` to hide the nav link) |
| `src/components/Header.tsx`, `src/lib/i18n.ts` | "Local jobs" nav link in EN / HI / MR |
| `dev-fixtures/jobs.json` | Sample jobs for `/jobs?demo=1` in development (fictional, example.com links) |
| `.gitignore` | Ignores `data/live/jobs.json` (third-party job data must not be republished in this public repo) |

## Rules the page follows (do not remove)

- **Source label:** every card shows `job.attribution` (e.g. "Jobs by Adzuna"). The job sources require it.
  Adzuna asks for at least 116 x 23 pixels, linked to Adzuna.
- **Adzuna licence:** Adzuna needs a licence for counts and analysis ("7 jobs at 6 companies need data entry").
  Testing on your computer is fine (up to 14 days). **Before this page is public**, get the licence
  (api-partnerships@adzuna.com), or remove `adzuna` from `AUTOMATION_SOURCES` in `jobs-module/.env`.
  Adzuna jobs are then not on the page.
- **Apply** opens `job.applyUrl` unchanged in a new tab.
- Write about the **work**, never about the people who do it.
- Jobs older than 30 days are hidden even if the file is old.
- A person who clicks "This job is closed" is counted once per job (hashed IP, no IP is stored).
  Three different people hide the job at the next jobs-module run.

## Run it locally

1. Put the two projects side by side:
   ```
   Projects/
     Solvenation/
     jobs-module/
   ```
2. In `jobs-module/.env`: `SITE_DATA_DIR=../Solvenation/data/live`
3. In `jobs-module`: `python -m jobs fetch` (works without an API key), then
   `python -m jobs run` to keep it updated.
4. In `Solvenation`: `npm run dev`, open http://localhost:3000/jobs
   (or http://localhost:3000/jobs?demo=1 for sample jobs without the module).

## Hosting later

Same constraint as `problems.json`: the site and the jobs module must share the `data/live` folder
(same machine or VPS). On serverless hosting (e.g. Vercel) the file system is read-only, so both
`problems.json` and `jobs.json` would need another delivery method (e.g. a small storage bucket or
database) — decide this once for both.

## Automatic updates (public site)

- `.github/workflows/update-jobs.yml` gets new jobs every 12 hours and saves `jobs.json` in the branch `jobs-data`.
  It uses only free company feeds (`jobs-module/companies.json`), so no API key is needed.
- `jobs-source.json` holds the web address of that file. The site reads it in production and keeps it for 15 minutes.
  In development, and when `url` is empty, the site reads `data/live/jobs.json`.
- On a hosted site, "This job is closed" is hidden, because the host cannot save the reports.
- GitHub turns off timers in forks at first (Actions tab), and after 60 days without activity in the repository.
