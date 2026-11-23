import { NextResponse } from "next/server";
import { generateWeeklyReports } from "@/lib/reports/generate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Vercel Cron entry point: Monday 06:00 UTC, previous seven days. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET is not configured." }, { status: 503 });
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const results = await generateWeeklyReports();
    return NextResponse.json({ ranAt: new Date().toISOString(), results });
  } catch (error) {
    console.error("[oline] weekly report cron failed", error);
    return NextResponse.json({ error: "The weekly report run failed." }, { status: 500 });
  }
}
