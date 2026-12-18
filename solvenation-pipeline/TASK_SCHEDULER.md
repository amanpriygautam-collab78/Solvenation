# Windows Task Scheduler Setup — Solvenation Pipeline

All schedule intervals, IST hours, and AI free-tier quotas live in `config.yaml` under `schedule:`. You only need **two** lightweight Windows Task Scheduler triggers pointing at `run_scheduler.py`:

1. **Hourly tick** (runs every 60 minutes; `run_scheduler.py` automatically checks which jobs are due in IST, applies ETag/If-Modified-Since, rotates GDELT slices, runs AI batches at 09:00 / 14:00 / 20:00 IST, and respects exponential backoff).
2. **Startup catch-up** (runs once on logon/startup with `--catchup` to pull any missed runs from the last 24 hours).

---

## Option A: One-command setup (PowerShell)

Open PowerShell in `C:\Users\Atharva\OneDrive\Desktop\Solvenation\solvenation-pipeline` and run:

```powershell
$python = "C:\Users\Atharva\OneDrive\Desktop\Solvenation\solvenation-pipeline\.venv\Scripts\python.exe"
$script = "C:\Users\Atharva\OneDrive\Desktop\Solvenation\solvenation-pipeline\run_scheduler.py"
$workdir = "C:\Users\Atharva\OneDrive\Desktop\Solvenation\solvenation-pipeline"

# 1. Hourly tick (repeats every 1 hour indefinitely)
$hourlyAction = New-ScheduledTaskAction -Execute $python -Argument "`"$script`"" -WorkingDirectory $workdir
$hourlyTrigger = New-ScheduledTaskTrigger -Once -At (Get-Date).Date.AddHours(6) -RepetitionInterval (New-TimeSpan -Hours 1)
Register-ScheduledTask -TaskName "SolvenationPipelineHourly" -Action $hourlyAction -Trigger $hourlyTrigger -Description "Solvenation hourly IST pipeline tick" -Force

# 2. Startup catch-up (runs if your PC was off and missed runs in the last 24h)
$catchupAction = New-ScheduledTaskAction -Execute $python -Argument "`"$script`" --catchup" -WorkingDirectory $workdir
$catchupTrigger = New-ScheduledTaskTrigger -AtLogOn
Register-ScheduledTask -TaskName "SolvenationPipelineCatchup" -Action $catchupAction -Trigger $catchupTrigger -Description "Solvenation 24h catch-up on logon" -Force
```

---

## Option B: GUI steps (Task Scheduler)

1. Press **Win + R**, type `taskschd.msc`, and press **Enter**.
2. Click **Create Task...** on the right panel.
3. **General tab:** Name it `SolvenationPipelineHourly`.
4. **Triggers tab -> New...:**
   - Begin the task: **On a schedule** -> **Daily** starting at `06:00:00`.
   - Check **Repeat task every:** `1 hour`, for a duration of **Indefinitely**.
5. **Actions tab -> New...:**
   - Program/script: `C:\Users\Atharva\OneDrive\Desktop\Solvenation\solvenation-pipeline\.venv\Scripts\python.exe`
   - Add arguments: `run_scheduler.py`
   - Start in: `C:\Users\Atharva\OneDrive\Desktop\Solvenation\solvenation-pipeline`
6. **Settings tab:** Check **Run task as soon as possible after a scheduled start is missed**.
7. Click **OK**.
8. Repeat once more for `SolvenationPipelineCatchup` with Trigger = **At log on** and Arguments = `run_scheduler.py --catchup`.

---

## Where run logs are saved

- JSONL log file: `solvenation-pipeline/logs/pipeline_runs.jsonl`
- SQLite table: `pipeline_run_logs` and `schedule_state` in `solvenation-pipeline/pipeline.db`
