"""Run with:  python -m pytest -q"""
import os
import tempfile
from datetime import timedelta
from pathlib import Path

# Do this before importing the app: use a separate test database, and ignore every value in your own .env.
# Without this, a test run could write test data into the real website folder (SITE_DATA_DIR).
_tmp = tempfile.mkdtemp()
_example = Path(__file__).resolve().parents[1] / ".env.example"
for _line in _example.read_text(encoding="utf-8").splitlines():
    if "=" in _line and not _line.startswith("#"):
        os.environ[_line.split("=", 1)[0].strip()] = ""   # empty = use the default
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp}/test.db"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from jobs.database import ACTIVE, EXPIRED, POSSIBLY_CLOSED, Base, Job, SessionLocal, engine, utcnow  # noqa: E402
from jobs.fetchers.adzuna import load_sample  # noqa: E402
from jobs.freshness import run_freshness  # noqa: E402
from jobs.pipeline.areas import find_area  # noqa: E402
from jobs.fetchers.adzuna import normalize as normalize_adzuna  # noqa: E402
from jobs.pipeline.normalize import (build_job, clean_text, normalize_batch, parse_date,  # noqa: E402
                                     parse_salary_text)
from jobs.store import save_jobs  # noqa: E402


@pytest.fixture(autouse=True)
def fresh_db():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    yield


def _raw(id_, title="Data Analyst", loc="Bhandup West, Mumbai", days_old=1, city="Mumbai", company="Acme"):
    return {"id": id_, "title": title, "redirect_url": f"https://example.com/{id_}",
            "created": (utcnow() - timedelta(days=days_old)).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "company": {"display_name": company}, "location": {"display_name": loc},
            "category": {"tag": "it-jobs", "label": "IT Jobs"}, "_searched_city": city}


# ---------- Area finder ----------
@pytest.mark.parametrize("text, city, area", [
    ("Bhandup West, Mumbai", "Mumbai", "Bhandup West"),
    ("Mulund (E), Mumbai", "Mumbai", "Mulund East"),
    ("Vikhroli, Mumbai 400083", "Mumbai", "Vikhroli East"),
    ("Andheri (W)", "Mumbai", "Andheri West"),
    ("BKC, Mumbai", "Mumbai", "Bandra Kurla Complex"),
    ("Thane 400601", "Thane", "Thane West"),
    ("Kasarvadavali, Thane", "Thane", "Ghodbunder Road"),
    ("CBD Belapur, Navi Mumbai", "Navi Mumbai", "Belapur"),
    ("Thane, Maharashtra", "Thane", None),
    ("Mumbai", "Mumbai", None),
    ("Comfort Zone, Mumbai", "Mumbai", None),
    ("Pune, Maharashtra", None, None),
])
def test_find_area(text, city, area):
    match = find_area(text)
    assert (match.city, match.area) == (city, area)


# ---------- Cleaning ----------
def test_clean_text_removes_html():
    assert clean_text("<strong>Python</strong> &amp; SQL<br>") == "Python & SQL"


def test_normalize_rejects_bad_jobs():
    assert normalize_adzuna(_raw("1", title=""))[1] == "missing title"
    assert normalize_adzuna(_raw("2", loc="Pune, Maharashtra"))[1].startswith("outside region")


def test_batch_removes_duplicates():
    jobs, skipped = normalize_batch([_raw("1"), _raw("2"), _raw("3", title="Accountant")])
    assert len(jobs) == 2 and skipped["duplicate"] == 1


def test_sample_data_pipeline():
    raw, fetched = load_sample()
    jobs, skipped = normalize_batch(raw)
    assert set(fetched) == {"Mumbai", "Thane", "Navi Mumbai"}
    assert len(jobs) > 30 and skipped.get("missing title") == 1 and skipped.get("outside region") == 1


# ---------- Database + freshness ----------
def _save(raws, fetched=None):
    jobs, _ = normalize_batch(raws)
    with SessionLocal() as s:
        result = save_jobs(s, jobs, fetched or {"Mumbai": True})
        run_freshness(s, check_links=False)
    return result


def _status(external_id):
    with SessionLocal() as s:
        job = s.query(Job).filter_by(external_id=external_id).one_or_none()
        return None if job is None else job.status


def test_fetch_twice_does_not_double():
    assert _save([_raw("1"), _raw("2", title="Accountant")]) == (2, 0)
    assert _save([_raw("1"), _raw("2", title="Accountant")]) == (0, 2)
    with SessionLocal() as s:
        assert s.query(Job).count() == 2


def test_missing_job_becomes_possibly_closed_then_expired():
    _save([_raw("1"), _raw("2", title="Accountant")])
    _save([_raw("1")])
    assert _status("2") == POSSIBLY_CLOSED
    _save([_raw("1")])
    _save([_raw("1")])
    assert _status("2") == EXPIRED
    _save([_raw("1"), _raw("2", title="Accountant")])  # it comes back
    assert _status("2") == ACTIVE


def test_failed_city_does_not_expire_jobs():
    _save([_raw("1"), _raw("t1", loc="Thane West, Thane", city="Thane")], {"Mumbai": True, "Thane": True})
    for _ in range(4):  # Thane fetch failed four times -> not in fetched dict
        _save([_raw("1")], {"Mumbai": True})
    assert _status("t1") == ACTIVE


def test_partial_fetch_only_counts_newer_jobs():
    _save([_raw("new", days_old=1), _raw("old", title="Accountant", days_old=20)])
    # Page limit reached: we only got jobs down to 2 days old. The 20-day-old job was simply not fetched.
    _save([_raw("new", days_old=1), _raw("mid", title="Clerk", days_old=2)], {"Mumbai": False})
    assert _status("old") == ACTIVE


def test_old_job_expires():
    _save([_raw("1", days_old=45)])
    assert _status("1") == EXPIRED


# ---------- API ----------
def test_api_list_filter_and_report():
    from jobs.api import app
    _save([_raw("1"), _raw("2", title="Accountant", loc="Mumbai"),
           _raw("3", title="Clerk", loc="Vashi, Navi Mumbai", city="Navi Mumbai")],
          {"Mumbai": True, "Navi Mumbai": True})
    with TestClient(app) as client:
        assert client.get("/health").json()["visible_jobs"] == 3

        page = client.get("/jobs", params={"city": "Mumbai", "locality": "bhandup"}).json()
        assert page["total"] == 2
        assert page["items"][0]["area"] == "Bhandup West"          # area job first
        assert page["items"][1]["is_city_wide"] is True            # then city-wide

        only_area = client.get("/jobs", params={"locality": "Bhandup", "include_city_wide": False}).json()
        assert only_area["total"] == 1

        job_id = page["items"][0]["id"]
        assert client.get(f"/jobs/{job_id}").json()["description"] is not None
        assert client.post(f"/jobs/{job_id}/report", json={}).json()["job_status"] == POSSIBLY_CLOSED
        # Same user again does not count twice
        assert client.post(f"/jobs/{job_id}/report", json={}).json()["reports"] == 1

        areas = client.get("/areas").json()
        mumbai = next(a for a in areas if a["city"] == "Mumbai")
        assert next(l for l in mumbai["localities"] if l["name"] == "Bhandup")["jobs"] == 1
        assert client.get("/categories").json()[0]["tag"] == "it-jobs"
        assert client.get("/jobs/99999").status_code == 404


# ---------- Fetcher (fake Adzuna server, no internet needed) ----------
def test_fetcher_pages_and_stops(monkeypatch):
    import httpx
    from jobs.config import settings
    from jobs.fetchers import adzuna

    monkeypatch.setattr(adzuna, "settings", type(settings)(**{**settings.__dict__,
        "adzuna_app_id": "x", "adzuna_app_key": "y", "results_per_page": 2, "request_delay_seconds": 0}))
    calls = []

    def handler(request):
        page = int(request.url.path.rsplit("/", 1)[1])
        calls.append(page)
        results = [_raw(f"{page}-a"), _raw(f"{page}-b")] if page < 3 else [_raw("3-a")]
        return httpx.Response(200, json={"count": 5, "results": results})

    client = httpx.Client(transport=httpx.MockTransport(handler))
    jobs, complete = adzuna.fetch_city("Mumbai", client, max_pages=10)
    assert calls == [1, 2, 3] and len(jobs) == 5 and complete is True

    calls.clear()
    jobs, complete = adzuna.fetch_city("Mumbai", client, max_pages=2)
    assert len(jobs) == 4 and complete is False   # page limit reached before the end


def test_fetcher_bad_keys(monkeypatch):
    import httpx
    from jobs.config import settings
    from jobs.fetchers import adzuna
    monkeypatch.setattr(adzuna, "settings", type(settings)(**{**settings.__dict__,
        "adzuna_app_id": "x", "adzuna_app_key": "y"}))
    client = httpx.Client(transport=httpx.MockTransport(lambda r: httpx.Response(401, text="bad")))
    with pytest.raises(adzuna.AdzunaError, match="refused the key"):
        adzuna.fetch_city("Mumbai", client)


# =====================  New in v1.1: more sources, call budget, duplicates  =====================
import json  # noqa: E402

import httpx  # noqa: E402

from jobs.config import settings as _settings  # noqa: E402
from jobs.quota import CallBudget, QuotaReached  # noqa: E402


def _patched(module, monkeypatch, **changes):
    monkeypatch.setattr(module, "settings", type(_settings)(**{**_settings.__dict__, "request_delay_seconds": 0,
                                                                **changes}))


def test_parse_helpers():
    assert parse_salary_text("₹15,000 - ₹22,000 per month") == (180000, 264000)
    assert parse_salary_text("3.5 LPA") == (350000, 350000)
    assert parse_salary_text("₹18k - ₹25k / month") == (216000, 300000)
    assert parse_salary_text("Competitive") == (None, None)
    assert parse_date("2026-12-10T00:00:00.0000000").day == 10          # Jooble: 7 decimals
    assert parse_date(1797609091741).year == 2026                       # Lever: epoch milliseconds


def test_call_budget_stops_at_limit():
    budget = CallBudget("testsource", 2)
    budget.spend()
    budget.spend()
    assert budget.remaining() == 0
    with pytest.raises(QuotaReached):
        budget.spend()


def test_jooble_fetch_and_normalize(monkeypatch):
    from jobs.fetchers import jooble
    _patched(jooble, monkeypatch, jooble_api_key="k", jooble_pages_per_city=5)
    seen = []

    def handler(request):
        body = json.loads(request.content)
        seen.append((request.method, request.url.path, body["location"], body["page"]))
        jobs = [{"id": int(body["page"]) * 10 + i, "title": f"Clerk {body['page']}{i}", "company": "Acme",
                 "location": "Bhandup West, Mumbai", "link": f"https://jooble.org/x/{body['page']}{i}",
                 "salary": "₹20,000 per month", "updated": "2026-12-20T00:00:00.0000000", "type": "Full-time"}
                for i in range(2)]
        return httpx.Response(200, json={"totalCount": 3 if body["page"] == "1" else 3,
                                         "jobs": jobs if body["page"] == "1" else jobs[:1]})

    client = httpx.Client(transport=httpx.MockTransport(handler))
    jobs, complete = jooble.fetch_city("Mumbai", client, CallBudget("jooble_t", 10))
    assert seen[0] == ("POST", "/api/k", "Mumbai", "1") and len(jobs) == 3 and complete
    job, _ = jooble.normalize({**jobs[0], "_searched_city": "Mumbai"})
    assert job["area"] == "Bhandup West" and job["salary_min"] == 240000 and job["source"] == "jooble"


def test_jsearch_fetch_and_normalize(monkeypatch):
    from jobs.fetchers import jsearch
    _patched(jsearch, monkeypatch, rapidapi_key="r")

    def handler(request):
        assert request.headers["X-RapidAPI-Key"] == "r"
        assert request.url.params["country"] == "in" and "Thane" in request.url.params["query"]
        return httpx.Response(200, json={"status": "OK", "data": [{
            "job_id": "a1", "job_title": "QA Engineer", "employer_name": "Acme", "job_publisher": "Naukri.com",
            "job_apply_link": "https://naukri.com/x", "job_location": "Wagle Estate, Thane, Maharashtra",
            "job_country": "IN", "job_employment_type": "FULLTIME", "job_min_salary": 30000,
            "job_max_salary": 40000, "job_salary_period": "MONTH",
            "job_posted_at_datetime_utc": "2026-12-20T10:00:00.000Z"}]})

    client = httpx.Client(transport=httpx.MockTransport(handler))
    jobs, complete = jsearch.fetch_city("Thane", client, CallBudget("jsearch_t", 10))
    job, _ = jsearch.normalize({**jobs[0], "_searched_city": "Thane"})
    assert complete and job["area"] == "Wagle Estate" and job["salary_max"] == 480000
    assert job["job_type"] == "Full-time" and job["publisher"] == "Naukri.com"


def test_greenhouse_and_lever_feeds(monkeypatch, tmp_path):
    from jobs.fetchers import ats
    companies = tmp_path / "companies.json"
    companies.write_text(json.dumps([{"name": "Acme", "ats": "greenhouse", "board": "acme"},
                                     {"name": "Beta", "ats": "lever", "board": "beta"}]))
    _patched(ats, monkeypatch, companies_file=str(companies))

    def handler(request):
        if "greenhouse" in request.url.host:
            assert request.url.path == "/v1/boards/acme/jobs"
            return httpx.Response(200, json={"jobs": [
                {"id": 1, "title": "Data Analyst", "absolute_url": "https://boards.greenhouse.io/acme/jobs/1",
                 "location": {"name": "Powai, Mumbai"}, "first_published": "2026-12-19T10:00:00-05:00",
                 "content": "&lt;p&gt;Hello&lt;/p&gt;", "departments": [{"name": "Analytics"}]},
                {"id": 2, "title": "Engineer", "absolute_url": "https://boards.greenhouse.io/acme/jobs/2",
                 "location": {"name": "Bengaluru"}}]})
        assert request.url.path == "/v0/postings/beta"
        return httpx.Response(200, json=[{"id": "l1", "text": "Sales Intern", "hostedUrl": "https://jobs.lever.co/beta/l1",
                                          "createdAt": 1797609091741, "categories": {
                                              "location": "Vashi, Navi Mumbai", "commitment": "Internship"}}])

    monkeypatch.setattr(ats, "new_client", lambda: httpx.Client(transport=httpx.MockTransport(handler)))
    monkeypatch.setattr(ats, "save_raw", lambda *a: None)
    from jobs.quota import UnlimitedBudget
    raw_gh, keys_gh = ats.greenhouse.fetch_all(UnlimitedBudget())
    raw_lv, keys_lv = ats.lever.fetch_all(UnlimitedBudget())
    jobs, skipped = normalize_batch(raw_gh + raw_lv)
    assert keys_gh == {"greenhouse:acme": True} and keys_lv == {"lever:beta": True}
    assert {j["area"] for j in jobs} == {"Powai", "Vashi"} and skipped["outside region"] == 1
    gh = next(j for j in jobs if j["source"] == "greenhouse")
    assert gh["company"] == "Acme" and gh["description"] == "Hello" and gh["category_label"] == "Analytics"
    assert next(j for j in jobs if j["source"] == "lever")["job_type"] == "Internship"


def test_cross_source_duplicate_hidden_then_shown_again():
    from jobs.fetchers import jooble
    adz = _raw("A1", title="Data Analyst", loc="Thane West, Thane", city="Thane", company="Acme")
    joo = {"_source": "jooble", "id": 9, "title": "Data Analyst", "company": "Acme", "location": "Thane West",
           "link": "https://jooble.org/9", "updated": "2026-12-20T00:00:00", "_searched_city": "Thane"}
    # Different runs: Adzuna today, Jooble tomorrow -> both saved, only one shown.
    _save([adz], {"adzuna": {"Thane": True}})
    jobs, _ = normalize_batch([joo])
    with SessionLocal() as s:
        save_jobs(s, jobs, {"jooble": {"Thane": True}})
        rows = s.query(Job).order_by(Job.id).all()
        assert len(rows) == 2 and rows[0].duplicate_of is None and rows[1].duplicate_of == rows[0].id
    # Adzuna copy closes (too old) -> the Jooble copy becomes visible.
    with SessionLocal() as s:
        first = s.query(Job).filter_by(source="adzuna").one()
        first.posted_at = utcnow() - timedelta(days=60)
        s.commit()
        run_freshness(s, check_links=False)
        assert s.query(Job).filter_by(source="jooble").one().duplicate_of is None
    assert jooble.NAME == "jooble"


def test_api_attribution_and_root_redirect():
    from jobs.api import app
    _save([_raw("1")], {"adzuna": {"Mumbai": True}})
    with TestClient(app) as client:
        item = client.get("/jobs").json()["items"][0]
        assert item["attribution"] == "Jobs by Adzuna" and item["attribution_url"].startswith("https://www.adzuna")
        r = client.get("/", follow_redirects=False)
        assert r.status_code in (302, 307) and r.headers["location"] == "/docs"
        assert "api_calls_this_month" in client.get("/stats").json()


def test_refresh_skips_sources_without_keys(monkeypatch):
    from jobs import service
    monkeypatch.setattr(service, "settings", type(_settings)(**{**_settings.__dict__,
                                                                "sources": ["adzuna", "jooble", "jsearch"],
                                                                "adzuna_app_id": "", "adzuna_app_key": ""}))
    from jobs.fetchers import adzuna, jooble, jsearch
    for mod in (adzuna, jooble, jsearch):
        monkeypatch.setattr(mod, "settings", type(_settings)(**{**_settings.__dict__, "adzuna_app_id": "",
                                                               "adzuna_app_key": "", "jooble_api_key": "",
                                                               "rapidapi_key": ""}))
    summary = service.run_refresh()
    assert all(v.startswith("skipped") for v in summary["sources"].values()) and "note" in summary


# =====================  New in v1.2: website export + report queue  =====================
def test_site_export_and_report_queue(monkeypatch, tmp_path):
    from jobs import site_export
    monkeypatch.setattr(site_export, "settings",
                        type(_settings)(**{**_settings.__dict__, "site_data_dir": str(tmp_path)}))
    _save([_raw("1", title="Data Entry Operator"), _raw("2", title="Accountant", loc="Mumbai")], {"adzuna": {"Mumbai": True}})
    with SessionLocal() as s:
        path = site_export.export_site_file(s)
    data = json.loads(path.read_text())
    assert data["total"] == 2 and data["jobs"][0]["attribution"] == "Jobs by Adzuna"
    ids = {j["id"] for j in data["jobs"]}
    assert ids == {"adzuna:1", "adzuna:2"}
    mumbai = next(a for a in data["areas"] if a["city"] == "Mumbai")
    assert mumbai["totalJobs"] == 2 and mumbai["cityWideJobs"] == 1
    assert not list(tmp_path.glob(".*.tmp"))  # atomic write left no temp file

    # Three different users report job 1 from the website -> hidden after the next sync.
    queue = tmp_path / "local_queues" / "job_reports.json"
    queue.parent.mkdir(parents=True)
    queue.write_text(json.dumps([{"jobId": "adzuna:1", "reporter": f"u{i}"} for i in range(3)] +
                                [{"jobId": "adzuna:1", "reporter": "u0"},          # same user twice
                                 {"jobId": "adzuna:999", "reporter": "u9"}]))       # unknown job
    with SessionLocal() as s:
        result = site_export.sync_site(s)
    assert result["reports_imported"] == 3 and json.loads(queue.read_text()) == []
    assert [j["id"] for j in json.loads(path.read_text())["jobs"]] == ["adzuna:2"]


def test_export_skipped_without_site_dir(monkeypatch):
    from jobs import site_export
    monkeypatch.setattr(site_export, "settings", type(_settings)(**{**_settings.__dict__, "site_data_dir": ""}))
    with SessionLocal() as s:
        assert site_export.export_site_file(s) is None and site_export.import_site_reports(s) == 0


# =====================  New in v1.3: jobs with work that software could do  =====================
from jobs import routine, service  # noqa: E402
from jobs.fetchers import adzuna, common, jooble, jsearch  # noqa: E402
from jobs.pipeline.automation import TASKS, find_routine_work, looks_like_scam  # noqa: E402


@pytest.mark.parametrize("title, text, level, task", [
    ("Data Entry Operator", "", "most", "data_entry"),
    ("Back Office Executive", "filing and MIS reports", "most", "office_paperwork"),
    ("KYC Executive", "verify documents", "most", "document_check"),
    ("Billing Executive", "", "most", "bills_accounts"),
    ("MIS Executive", "", "most", "reports"),
    ("Telecaller", "", "part", "calls"),
    ("Customer Care Executive", "answer customer queries", "part", "questions"),
    ("Receptionist", "", "part", "bookings"),
    ("Secretary to Director", "", "part", "bookings"),                      # not a director
    ("Accounts Executive - Procure to Pay", "invoice processing", "part", "bills_accounts"),
    ("Account Executive", "Tally, bank reconciliation, TDS", "part", "bills_accounts"),
])
def test_finds_routine_work(title, text, level, task):
    match = find_routine_work(title, text)
    assert match and (match.level, match.tasks[0]) == (level, task)


@pytest.mark.parametrize("title, text", [
    ("Backend Developer", "data processing, back end operations, MIS reports, data entry forms"),
    ("Nurse", "maintain records and appointments"),
    ("Delivery Boy", "delivery challan, orders"),
    ("Office Boy", "filing, courier"),
    ("Mathematics Teacher", ""),
    ("Sales Manager", "lead generation, cold calls, daily reports"),
    ("Account Executive", "client servicing for an advertising agency"),   # not accounts work
    ("SAP Payroll Consultant", "payroll processing"),
    ("Sales Executive", "Our company is on the payroll of ABC"),
    ("", "data entry"),
])
def test_leaves_out_other_work(title, text):
    assert find_routine_work(title, text) is None


def test_evidence_is_from_the_ad_and_readable():
    match = find_routine_work("MIS Executive", "Prepare daily MIS reports. V-lookup. GST filing in Tally.")
    assert "MIS reports" in match.evidence and not any("mis" in e.split() for e in match.evidence)
    # A phrase never crosses a full stop or a slash.
    assert find_routine_work("Business Development Executive/Assistant Manager", "") is None


def test_every_task_has_plain_one_line_texts():
    for t in TASKS:
        assert t.label and t.idea.endswith(".") and "\n" not in t.idea and len(t.idea) <= 110, t.key
    assert len({t.key for t in TASKS}) == len(TASKS) == 11


def test_scam_ads_are_left_out_but_honest_warnings_stay():
    assert looks_like_scam("Data Entry", "Registration fee Rs 500 to start")
    assert looks_like_scam("Typing work at home", "No time bound, earn 5000 weekly")
    assert not looks_like_scam("Data Entry Operator", "We never ask for a registration fee.")
    raw = _raw("9", title="Home typing work, earn 9000 per week")
    jobs, skipped = normalize_batch([raw, _raw("10", title="Data Entry Operator")])
    assert len(jobs) == 1 and skipped == {"possible scam ad": 1}


def _use(monkeypatch, *modules, **changes):
    """The same changed settings in several modules."""
    for module in modules:
        _patched(module, monkeypatch, **changes)


def test_export_has_routine_work_and_no_estimated_salary(monkeypatch, tmp_path):
    from jobs import site_export
    _use(monkeypatch, site_export, site_data_dir=str(tmp_path))
    raw = [{**_raw("1", title="Data Entry Operator"), "salary_min": 200000, "salary_max": 200000, "salary_is_predicted": "1"},
           {**_raw("2", title="Billing Executive"), "salary_min": 900000, "salary_max": 900000, "salary_is_predicted": "0"}]
    raw.append(_raw("3", title="Python Developer"))
    _save(raw, {"adzuna": {"Mumbai": True}})
    with SessionLocal() as s:
        data = json.loads(site_export.export_site_file(s).read_text())
    jobs = {j["id"]: j for j in data["jobs"]}
    assert jobs["adzuna:1"]["automation"] == {"level": "most", "tasks": ["data_entry"], "evidence": ["data entry"]}
    assert set(jobs) == {"adzuna:1", "adzuna:2"}  # the developer job is not on the website
    assert jobs["adzuna:1"]["salaryMin"] is None and jobs["adzuna:2"]["salaryMin"] == 900000  # Adzuna's estimate is hidden
    assert [t["key"] for t in data["tasks"]] == [t.key for t in TASKS] and data["isSample"] is False


def test_source_without_permission_is_not_used_for_routine_work(monkeypatch):
    _save([_raw("1", title="Data Entry Operator")], {"adzuna": {"Mumbai": True}})
    with SessionLocal() as s:
        job = s.query(Job).one()
        assert routine.routine_work(job) and routine.needs_adzuna_reminder([job])
        _use(monkeypatch, routine, automation_sources=["jooble", "jsearch"])
        assert routine.routine_work(job) is None and routine.task_summary([job]) == []
        assert not routine.needs_adzuna_reminder([job])


def test_api_filters_routine_work():
    from jobs.api import app
    _save([_raw("1", title="Data Entry Operator", company="Acme"), _raw("2", title="Data Entry Clerk", company="ACME"),
           _raw("3", title="Telecaller", company="Zeta", loc="Mumbai"), _raw("4", title="Python Developer")],
          {"adzuna": {"Mumbai": True}})
    with TestClient(app) as client:
        assert client.get("/jobs").json()["total"] == 4
        page = client.get("/jobs", params={"routine": True, "page_size": 2}).json()
        assert page["total"] == 3 and len(page["items"]) == 2 and page["items"][0]["automation"]["tasks"]
        assert client.get("/jobs", params={"task": "calls"}).json()["total"] == 1
        assert client.get("/jobs", params={"task": "wrong"}).status_code == 422
        tasks = client.get("/tasks").json()
        assert (tasks[0]["key"], tasks[0]["jobs"], tasks[0]["companies"]) == ("data_entry", 2, 1)  # Acme = ACME
        assert client.get("/tasks", params={"locality": "Bhandup"}).json()[0]["jobs"] == 2


def test_sample_jobs_never_mix_with_real_jobs(monkeypatch, tmp_path):
    from jobs import site_export
    _use(monkeypatch, site_export, site_data_dir=str(tmp_path))
    first = service.run_refresh(sample=True)
    assert first["saved"] > 40 and json.loads((tmp_path / "jobs.json").read_text())["isSample"] is True
    assert "Data entry and typing" in first["work_software_could_do"]["jobs_by_task"]

    # The first real fetch removes the sample jobs.
    monkeypatch.setattr(service, "fetch_sources", lambda **_: ([{**_raw("77", title="Billing Executive"), "_source": "adzuna"}],
                                                               {"adzuna": {"Mumbai": True}}, {"adzuna": "1 jobs"}))
    service.run_refresh()
    data = json.loads((tmp_path / "jobs.json").read_text())
    assert [j["id"] for j in data["jobs"]] == ["adzuna:77"] and data["isSample"] is False
    # From then on, sample jobs are refused.
    assert service.run_refresh(sample=True)["note"].startswith("Nothing changed")
    assert json.loads((tmp_path / "jobs.json").read_text())["total"] == 1


def test_searches_take_the_next_phrases_every_run(monkeypatch, tmp_path):
    monkeypatch.chdir(tmp_path)  # raw files go to a temp folder
    _use(monkeypatch, common, jooble, jooble_api_key="k", search_phrases=["data entry", "billing", "telecaller"],
         phrases_per_run=2, cities=["Mumbai", "Thane"])
    asked = []

    def handler(request):
        body = json.loads(request.content)
        asked.append((body["keywords"], body["location"]))
        return httpx.Response(200, json={"totalCount": 1, "jobs": [
            {"id": len(asked), "title": "Clerk", "company": f"C{len(asked)}", "location": body["location"], "link": "https://x.in/1"}]})

    monkeypatch.setattr(common, "new_client", lambda: httpx.Client(transport=httpx.MockTransport(handler)))
    raw, fetched = jooble.fetch_all(CallBudget("jooble", 100))
    assert asked == [("data entry", "Mumbai"), ("data entry", "Thane"), ("billing", "Mumbai"), ("billing", "Thane")]
    assert fetched["Thane|billing"] is True and raw[0]["_search_key"] == "Mumbai|data entry"
    assert jooble.normalize(raw[0])[0]["searched_city"] == "Mumbai|data entry"

    asked.clear()
    jooble.fetch_all(CallBudget("jooble", 100))
    assert [a[0] for a in asked] == ["telecaller", "telecaller", "data entry", "data entry"]

    # The call limit is reached in the middle: the jobs so far are kept, and the same phrase comes first next time.
    asked.clear()
    raw, _ = jooble.fetch_all(CallBudget("jooble", 9))   # 8 calls were used above
    assert asked == [("billing", "Mumbai")] and len(raw) == 1
    asked.clear()
    jooble.fetch_all(CallBudget("jooble", 100))
    assert asked[0] == ("billing", "Mumbai")


def test_adzuna_and_jsearch_ask_for_the_phrase(monkeypatch):
    _use(monkeypatch, adzuna, common, adzuna_app_id="x", adzuna_app_key="y")
    _use(monkeypatch, jsearch, rapidapi_key="r")
    asked = []

    def handler(request):
        asked.append(request.url.params.get("what_phrase") or request.url.params.get("query"))
        return httpx.Response(200, json={"count": 0, "results": [], "status": "OK", "data": []})

    client = httpx.Client(transport=httpx.MockTransport(handler))
    adzuna.fetch_city("Thane", client, budget=CallBudget("a", 5), phrase="data entry")
    jsearch.fetch_city("Thane", client, CallBudget("j", 5), phrase="data entry")
    jsearch.fetch_city("Thane", client, CallBudget("j", 5))
    assert asked == ["data entry", "data entry jobs in Thane, India", "jobs in Thane, India"]


def test_partial_relevance_search_says_nothing_about_missing_jobs():
    """Jooble sorts by relevance: after a partial fetch, a job that is not there may still be open."""
    def job(i):
        return build_job(source="jooble", external_id=i, title=f"Clerk {i}", company="Acme", url=f"https://x.in/{i}",
                         location_text="Mumbai", searched_city="Mumbai|clerk",
                         posted_at=utcnow() - timedelta(days=i))[0]
    with SessionLocal() as s:
        save_jobs(s, [job(1), job(2)], {"jooble": {"Mumbai|clerk": True}})
        save_jobs(s, [job(2)], {"jooble": {"Mumbai|clerk": False}})
        assert {j.external_id: j.missed_refreshes for j in s.query(Job)} == {"1": 0, "2": 0}
        save_jobs(s, [job(2)], {"jooble": {"Mumbai|clerk": True}})
        assert {j.external_id: j.missed_refreshes for j in s.query(Job)} == {"1": 1, "2": 0}


def test_scheduler_spreads_the_calls_over_the_month(monkeypatch):
    _use(monkeypatch, service, sources=["jooble"])
    _use(monkeypatch, jooble, jooble_api_key="k", jooble_monthly_call_limit=100)
    monkeypatch.setattr(jooble, "fetch_all", lambda budget: ([], {"Mumbai": True}))
    monkeypatch.setattr(CallBudget, "share_until_today", lambda self: 10.0)
    assert service.fetch_sources(paced=True)[2]["jooble"].startswith("0 jobs")
    CallBudget("jooble", 100).spend(10)
    assert service.fetch_sources(paced=True)[2]["jooble"] == service.WAITING
    assert "note" not in service.run_refresh(paced=True)          # waiting is normal, not a missing key
    assert service.fetch_sources()[2]["jooble"].startswith("0 jobs")  # a fetch by hand does not wait


def test_env_example_lists_every_setting():
    code = (Path(service.__file__).parent / "config.py").read_text(encoding="utf-8")
    import re
    used = set(re.findall(r'(?:_str|_int|_float|_list|os\.getenv)\("([A-Z_]+)"', code))
    listed = {line.split("=", 1)[0] for line in _example.read_text(encoding="utf-8").splitlines()
              if "=" in line and not line.startswith("#")}
    assert used == listed
    from jobs.config import DEFAULT_PHRASES
    assert f"SEARCH_PHRASES={DEFAULT_PHRASES}\n" in _example.read_text(encoding="utf-8")


def test_every_sample_job_is_marked_as_sample():
    from jobs.site_export import SAMPLE_ENDINGS
    for source in (adzuna, jooble, jsearch):
        for raw in source.load_sample()[0]:
            link = raw.get("redirect_url") or raw.get("link") or raw.get("job_apply_link")
            assert link is None or link.endswith(SAMPLE_ENDINGS[:2]), link


def test_same_work_at_the_same_company_is_one_group():
    from jobs.pipeline.normalize import NO_COMPANY, make_group_key as key
    same = key("Data Entry Operator", "Acme")
    assert key("Urgent Hiring: Data Entry Operator (Thane)", "ACME Pvt. Ltd.") == same
    assert key("Data Entry Operator", "Zeta") != same and key("Billing Executive", "Acme") != same
    assert key("Data Entry Operator", NO_COMPANY) is None
    assert key("Openings", "India Ltd") == "openings|india ltd"  # never empty


def test_smartrecruiters_feed(monkeypatch, tmp_path):
    from jobs.fetchers import ats
    from jobs.quota import UnlimitedBudget
    companies = tmp_path / "companies.json"
    companies.write_text(json.dumps([{"name": "Closed", "ats": "smartrecruiters", "board": "Closed"},
                                     {"name": "WNS", "ats": "smartrecruiters", "board": "WNS"}]))
    _patched(ats, monkeypatch, companies_file=str(companies))
    monkeypatch.setattr(ats.time, "sleep", lambda s: None)
    monkeypatch.setattr(ats, "save_raw", lambda *a: None)
    asked = []

    def handler(request):
        asked.append(request.url.path)
        if "/Closed/" in request.url.path:
            return httpx.Response(403)
        if request.url.path.endswith("/postings"):
            assert request.url.params["country"] == "in"
            item = {"releasedDate": (utcnow() - timedelta(days=90)).isoformat(), "typeOfEmployment": {"label": "Full-time"}}
            return httpx.Response(200, json={"totalFound": 2, "content": [
                {**item, "id": "1", "name": "Associate - Operations", "location": {"city": "Airoli", "region": "MH", "country": "in"}},
                {**item, "id": "2", "name": "Associate - Operations", "location": {"city": "Pune", "country": "in"}}]})
        return httpx.Response(200, json={"postingUrl": "https://jobs.smartrecruiters.com/WNS/1-associate", "jobAd": {"sections": {
            "jobDescription": {"text": "<p>Invoice processing, data entry and MIS reports</p>"}}}})

    monkeypatch.setattr(ats, "new_client", lambda: httpx.Client(transport=httpx.MockTransport(handler)))
    raw, keys = ats.smartrecruiters.fetch_all(UnlimitedBudget())
    assert keys == {"smartrecruiters:WNS": True}                 # the closed feed did not stop the next one
    assert [a for a in asked if a.endswith("/2")] == []          # no extra call for the job in Pune
    jobs, _ = normalize_batch(raw)
    assert [(j["area"], j["company"], j["job_type"]) for j in jobs] == [("Airoli", "WNS", "Full-time")]
    assert find_routine_work(jobs[0]["title"], jobs[0]["description"])
    with SessionLocal() as s:                                    # 90 days old, but still open in the company feed
        save_jobs(s, jobs, {"smartrecruiters": keys})
        run_freshness(s, check_links=False)
        assert s.query(Job).one().status == "active"


def test_company_list_is_valid():
    companies = json.loads((_example.parent / "companies.json").read_text(encoding="utf-8"))
    assert len(companies) > 20 and {c["ats"] for c in companies} == {"greenhouse", "lever", "smartrecruiters"}
    assert len({(c["ats"], c["board"]) for c in companies}) == len(companies)
