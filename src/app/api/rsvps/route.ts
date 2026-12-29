import { NextResponse, type NextRequest } from "next/server";
import { connection } from "next/server";
import { requireApiRole } from "@/lib/auth";
import { fetchStudentFeedData } from "@/lib/student-data";
import { upsertRsvpSchema } from "@/lib/validation";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

export async function GET() {
  await connection();

  const auth = await requireApiRole(["STUDENT"]);
  if (!auth.ok) return auth.response;

  const feed = await fetchStudentFeedData(
    auth.context.supabase,
    auth.context.profile
  );

  return NextResponse.json(
    {
      server_now: feed.server_now,
      rsvps: feed.history,
    },
    { headers: NO_STORE_HEADERS }
  );
}

export async function POST(request: NextRequest) {
  await connection();

  const auth = await requireApiRole(["STUDENT"]);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = upsertRsvpSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Invalid RSVP payload.",
        issues: parsed.error.issues,
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const { data: rsvp, error } = await auth.context.supabase.rpc(
    "upsert_meal_rsvp",
    {
      p_meal_id: parsed.data.meal_id,
      p_status: parsed.data.status,
    }
  );

  if (error) {
    const message = error.message ?? "";

    if (message.includes("CUTOFF_PASSED")) {
      return NextResponse.json(
        {
          error:
            "RSVP cutoff has passed for this meal. Your selection is locked.",
          code: "CUTOFF_PASSED",
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }
    if (message.includes("MEAL_NOT_FOUND")) {
      return NextResponse.json(
        { error: "Meal not found.", code: "MEAL_NOT_FOUND" },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }
    if (message.includes("FORBIDDEN_ROLE")) {
      return NextResponse.json(
        { error: "Only students can submit meal RSVPs.", code: "FORBIDDEN_ROLE" },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }
    if (message.includes("UNAUTHORIZED")) {
      return NextResponse.json(
        { error: "Authentication required.", code: "UNAUTHORIZED" },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { error: "Could not save RSVP. Please try again." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    {
      server_now: new Date().toISOString(),
      rsvp,
    },
    { headers: NO_STORE_HEADERS }
  );
}
