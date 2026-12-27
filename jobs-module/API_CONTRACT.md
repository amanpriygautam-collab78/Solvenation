# Jobs API: contract for the website (v1.3)

The Solvenation website does **not** use this API: it reads `data/live/jobs.json` (format at the end of this file).
The API is for other programs. Base URL (local): `http://127.0.0.1:8000` (opens the interactive docs at `/docs`).

> **Required by the job sources:** every job card must show the job's `attribution` text
> (e.g. "Jobs by Adzuna"), linked to `attribution_url` when it is not null. For Adzuna the label must be at
> least 116 x 23 pixels.
> The Apply button must open `apply_url` unchanged.
All responses are JSON. Only **visible** jobs are returned (closed and old jobs are hidden).
Your site's address must be in `ALLOWED_ORIGINS` in the jobs module's `.env` (CORS).

## GET `/jobs`: list jobs

| Parameter | Example | Notes |
|---|---|---|
| `city` | `Mumbai` | `Mumbai`, `Thane` or `Navi Mumbai` |
| `locality` | `Bhandup` | Matches Bhandup West and East. Area jobs come first. |
| `include_city_wide` | `true` | With `locality`: also show jobs where only the city is known (after area jobs) |
| `category` | `it-jobs` | `tag` from `/categories` |
| `q` | `python` | Search in title and company |
| `job_type` | `Full-time` | `Full-time` / `Part-time` |
| `posted_within_days` | `7` | 1–60 |
| `routine` | `true` | Only jobs with work that software could do |
| `task` | `data_entry` | Only this kind of routine work: `key` from `/tasks` |
| `page`, `page_size` | `1`, `20` | `page_size` max 100 |

Sort order: area jobs → city-wide jobs; inside each, active before possibly-closed; then newest first.

```json
{
  "total": 7,
  "page": 1,
  "page_size": 20,
  "items": [
    {
      "id": 12,
      "title": "Civil Site Engineer",
      "company": "Tejas Infra Projects",
      "city": "Mumbai",
      "locality": "Bhandup",
      "area": "Bhandup West",
      "is_city_wide": false,
      "location_text": "Bhandup West, Mumbai",
      "category": "engineering-jobs",
      "category_label": "Engineering",
      "job_type": "Full-time",
      "contract_type": "Permanent",
      "salary_min": 300000,
      "salary_max": 540000,
      "salary_text": null,
      "posted_at": "2026-12-17T03:00:00Z",
      "posted_days_ago": 1,
      "status": "active",
      "status_note": null,
      "apply_url": "https://www.adzuna.in/land/ad/...",
      "source": "adzuna",
      "publisher": null,
      "attribution": "Jobs by Adzuna",
      "attribution_url": "https://www.adzuna.in",
      "automation": null
    }
  ]
}
```

`automation` is `null` when no routine work was found. Else, for example:
`{"level": "most", "tasks": ["data_entry", "office_paperwork"], "evidence": ["data entry", "form filling"]}`
- `level`: `most` or `part` of the work looks routine
- `tasks`: kinds of work, the main one first
- `evidence`: words from the ad

Write about the **work**, not the people: "Most of this work looks routine", never "this person can be replaced".

### How to show a job card
- **Location:** `area` if present, else `"Across " + city` (when `is_city_wide` is true).
- **Age:** `"Posted " + posted_days_ago + " days ago"` (0 → "Posted today").
- **Salary:** if `salary_text` is set, show it as written. Else `salary_min`/`salary_max` are yearly INR.
  Hide when all are null. (Salaries guessed by Adzuna are not sent.)
- **Attribution (required):** a clear label, e.g. "Jobs by Adzuna" or "via Jooble", linked to
  `attribution_url` when not null. If `publisher` is set, you may add it: "via Google for Jobs · Naukri.com".
- **Status:** if `status` is `possibly_closed`, show `status_note` in grey.
- **Apply button:** open `apply_url` in a new tab.
- **"This job is closed" link:** call the report endpoint below.

## GET `/jobs/{id}`: one job
Same fields as above, plus `description` and `last_seen_at`. Returns 404 if the job is closed or unknown.

## POST `/jobs/{id}/report`: user says the job is closed
Body: `{"reason": "closed"}` (optional). Response: `{"ok": true, "job_status": "possibly_closed", "reports": 1}`.
Each user counts once per job. 3 reports hide the job.

## GET `/tasks`: kinds of work that software could do
Optional `?city=Thane` and `?locality=Bhandup`. Most jobs first.
```json
[{"key": "data_entry", "label": "Data entry and typing",
  "idea": "A form, scanner or voice typing app that fills in the records, so a person only checks them.",
  "jobs": 7, "companies": 6}]
```

## GET `/areas`: for the area dropdown
```json
[{"city": "Mumbai", "total_jobs": 16, "city_wide_jobs": 5,
  "localities": [{"name": "Andheri", "jobs": 2}, {"name": "Bhandup", "jobs": 2}]}]
```

## GET `/categories`: for the category filter
`[{"tag": "it-jobs", "label": "IT", "jobs": 9}]` (optional `?city=Thane`). Pass `tag` to `/jobs?category=`.

## GET `/health`
`{"status": "ok", "visible_jobs": 37, "last_fetch": {"at": "...", "ok": true}}`

## Example job card (React / Next.js)
```jsx
function JobCard({ job, onReport }) {
  const where = job.area ?? `Across ${job.city}`;
  const age = job.posted_days_ago === 0 ? "Posted today" : `Posted ${job.posted_days_ago} days ago`;
  return (
    <div className="job-card">
      <h3>{job.title}</h3>
      <p>{job.company} · {where}</p>
      <p>{age}{job.salary_text ? ` · ${job.salary_text}` : ""}</p>
      {job.status_note && <p className="muted">{job.status_note}</p>}
      <a href={job.apply_url} target="_blank" rel="noopener noreferrer">Apply</a>
      <button onClick={() => onReport(job.id)}>This job is closed</button>
      <small className="muted">
        {job.attribution_url
          ? <a href={job.attribution_url} target="_blank" rel="noopener noreferrer">{job.attribution}</a>
          : job.attribution}
      </small>
    </div>
  );
}
```

## Example (JavaScript / React)
```js
const API = "http://127.0.0.1:8000";

async function loadJobs({ city, locality, page = 1 }) {
  const params = new URLSearchParams({ page, page_size: 20 });
  if (city) params.set("city", city);
  if (locality) params.set("locality", locality);
  const res = await fetch(`${API}/jobs?${params}`);
  if (!res.ok) throw new Error(`Jobs API error ${res.status}`);
  return res.json(); // { total, page, page_size, items: [...] }
}

async function reportClosed(jobId) {
  await fetch(`${API}/jobs/${jobId}/report`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reason: "closed" }),
  });
}
```

## The file `data/live/jobs.json` (what the website reads)

```json
{
  "generatedAt": "2026-12-22T18:42:45Z",
  "isSample": false,
  "total": 34,
  "tasks": [{"key": "data_entry", "label": "Data entry and typing", "idea": "A form, scanner or ..."}],
  "areas": [{"city": "Mumbai", "totalJobs": 30, "cityWideJobs": 9, "localities": [{"name": "Bhandup", "jobs": 4}]}],
  "jobs": [{"id": "jsearch:js-2106", "title": "...", "company": "...", "city": "...", "locality": null, "area": null,
            "isCityWide": true, "salaryMin": null, "salaryMax": null, "salaryText": null, "postedAt": "...",
            "status": "active", "applyUrl": "...", "attribution": "via Google for Jobs", "attributionUrl": null,
            "automation": {"level": "most", "tasks": ["data_entry"], "evidence": ["data entry"]}}]
}
```
- `tasks` lists all 11 kinds of work. The website counts the jobs itself, so the counts follow the chosen city and area.
- `jobs` holds only jobs with work that software could do.
- `groupKey`: same key = same work at the same company. The website shows it as one card.
- `isSample: true` = made-up jobs. The page says so.
