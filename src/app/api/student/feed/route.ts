import { NextResponse } from "next/server";
import { connection } from "next/server";
import { requireApiRole } from "@/lib/auth";
import { fetchStudentFeedData } from "@/lib/student-data";

export async function GET() {
  await connection();

  const auth = await requireApiRole(["STUDENT"]);
  if (!auth.ok) return auth.response;

  const feed = await fetchStudentFeedData(
    auth.context.supabase,
    auth.context.profile
  );

  return NextResponse.json(feed, {
    headers: { "Cache-Control": "no-store" },
  });
}
