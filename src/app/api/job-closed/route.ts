import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";

/**
 * "This job is closed" button on /jobs.
 * Writes reports to data/live/local_queues/job_reports.json. The jobs module imports them on its next
 * run (3 different people hide a job). Same pattern as /api/still-a-problem.
 */
const JOB_ID = /^[a-z]+:[A-Za-z0-9_.:\-]{1,120}$/;
const MAX_QUEUE = 5000;

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { jobId?: string; reason?: string };
    const jobId = body.jobId?.trim() ?? "";
    if (!JOB_ID.test(jobId)) {
      return NextResponse.json({ ok: false, error: "Missing or invalid job" }, { status: 400 });
    }

    // Count each person once per job, without storing their IP address.
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "unknown";
    const reporter = createHash("sha256").update(`${ip}|${jobId}`).digest("hex").slice(0, 32);

    const queuePath = path.join(process.cwd(), "data", "live", "local_queues", "job_reports.json");
    await fs.mkdir(path.dirname(queuePath), { recursive: true });

    let queue: unknown[] = [];
    try {
      const parsed = JSON.parse(await fs.readFile(queuePath, "utf-8"));
      if (Array.isArray(parsed)) queue = parsed;
    } catch {
      queue = [];
    }
    if (queue.length >= MAX_QUEUE) {
      return NextResponse.json({ ok: false, error: "Too many reports waiting" }, { status: 503 });
    }

    queue.push({
      jobId,
      reason: (body.reason ?? "closed").toString().slice(0, 300),
      reporter,
      reportedAt: new Date().toISOString(),
    });
    await fs.writeFile(queuePath, JSON.stringify(queue, null, 2), "utf-8");
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: "Could not save the report" }, { status: 500 });
  }
}
