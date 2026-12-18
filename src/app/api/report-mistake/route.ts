import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      problemId?: string;
      problemTitle?: string;
      note?: string;
    };

    if (!body.problemId || !body.note || !body.note.trim()) {
      return NextResponse.json(
        { ok: false, error: "Please include a short note describing the mistake." },
        { status: 400 },
      );
    }

    const queuePath = path.join(
      process.cwd(),
      "data",
      "live",
      "mistake_reports_queue.json",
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

    existing.push({
      id: `mistake-${Date.now()}`,
      problemId: body.problemId,
      problemTitle: body.problemTitle ?? "",
      note: body.note.trim(),
      submittedAt: new Date().toISOString(),
    });

    await fs.writeFile(queuePath, JSON.stringify(existing, null, 2), "utf-8");
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Could not save report right now." },
      { status: 500 },
    );
  }
}
