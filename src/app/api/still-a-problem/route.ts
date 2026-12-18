import { NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";

/**
 * Local demo endpoint for the "Still a problem?" control.
 * Writes reports to data/live/still_a_problem_queue.json so /solvenation-admin
 * and the Stage 6 watcher can import them.
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      problemId?: string;
      problemTitle?: string;
      verdict?: "yes_still_problem" | "fixed_now";
      proofUrl?: string;
      note?: string;
    };

    if (!body.problemId || !body.verdict) {
      return NextResponse.json({ ok: false, error: "Missing fields" }, { status: 400 });
    }
    if (body.verdict === "fixed_now" && !body.proofUrl?.trim()) {
      return NextResponse.json(
        { ok: false, error: "A proof link is required when marking Fixed now." },
        { status: 400 },
      );
    }

    const queuePath = path.join(
      process.cwd(),
      "data",
      "live",
      "still_a_problem_queue.json",
    );
    await fs.mkdir(path.dirname(queuePath), { recursive: true });

    let existing: unknown[] = [];
    try {
      const raw = await fs.readFile(queuePath, "utf-8");
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) existing = parsed;
    } catch {
      existing = [];
    }

    existing.unshift({
      id: `still-${Date.now()}`,
      problemId: body.problemId,
      problemTitle: body.problemTitle ?? body.problemId,
      verdict: body.verdict,
      proofUrl: body.proofUrl?.trim() || undefined,
      note: body.note?.trim() || undefined,
      reportedAt: new Date().toISOString().slice(0, 10),
    });

    await fs.writeFile(queuePath, JSON.stringify(existing, null, 2), "utf-8");
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: "Could not write local queue" }, { status: 500 });
  }
}
