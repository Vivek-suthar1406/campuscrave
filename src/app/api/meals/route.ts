import { NextResponse, type NextRequest } from "next/server";
import { connection } from "next/server";
import { requireApiRole, resolveAuthorizedHallId } from "@/lib/auth";
import { APP_TIMEZONE, isMealLockedAt } from "@/lib/config";
import {
  createMealSchema,
  dateStringSchema,
  resolveCutoffUtcIso,
  uuidSchema,
} from "@/lib/validation";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

export async function GET(request: NextRequest) {
  await connection();

  const auth = await requireApiRole(["STUDENT", "HALL_ADMIN", "SUPER_ADMIN"]);
  if (!auth.ok) return auth.response;

  const { supabase, profile } = auth.context;
  const searchParams = request.nextUrl.searchParams;
  const rawHallId = searchParams.get("hallId");
  const rawDateFrom = searchParams.get("dateFrom");
  const rawDateTo = searchParams.get("dateTo");

  let filterHallId: string | null = null;
  if (rawHallId) {
    const parsedHall = uuidSchema.safeParse(rawHallId);
    if (!parsedHall.success) {
      return NextResponse.json(
        { error: "Invalid hallId query parameter." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    filterHallId = parsedHall.data;
  }

  if (profile.role === "HALL_ADMIN") {
    const access = resolveAuthorizedHallId(profile, filterHallId);
    if (!access.allowed) {
      return NextResponse.json(
        { error: "You cannot view another dining hall's management data." },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }
    filterHallId = access.hallId;
  }

  if (rawDateFrom && !dateStringSchema.safeParse(rawDateFrom).success) {
    return NextResponse.json(
      { error: "Invalid dateFrom parameter (expected YYYY-MM-DD)." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
  if (rawDateTo && !dateStringSchema.safeParse(rawDateTo).success) {
    return NextResponse.json(
      { error: "Invalid dateTo parameter (expected YYYY-MM-DD)." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  let query = supabase
    .from("meals")
    .select(
      "id, hall_id, meal_date, meal_type, main_course, sides, dietary_tags, cutoff_at, created_by, created_at, updated_at"
    )
    .order("meal_date", { ascending: false })
    .order("meal_type", { ascending: true });

  if (filterHallId) query = query.eq("hall_id", filterHallId);
  if (rawDateFrom) query = query.gte("meal_date", rawDateFrom);
  if (rawDateTo) query = query.lte("meal_date", rawDateTo);

  const { data, error } = await query;
  if (error) {
    return NextResponse.json(
      { error: "Failed to load meals." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  const serverNow = new Date().toISOString();
  const meals = (data ?? []).map((meal) => ({
    ...meal,
    is_locked: isMealLockedAt(meal.cutoff_at, serverNow),
  }));

  return NextResponse.json(
    { server_now: serverNow, timezone: APP_TIMEZONE, meals },
    { headers: NO_STORE_HEADERS }
  );
}

export async function POST(request: NextRequest) {
  await connection();

  const auth = await requireApiRole(["HALL_ADMIN", "SUPER_ADMIN"]);
  if (!auth.ok) return auth.response;

  const { supabase, profile } = auth.context;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = createMealSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Invalid meal data.",
        issues: parsed.error.issues,
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const hallAccess = resolveAuthorizedHallId(profile, parsed.data.hall_id);
  if (!hallAccess.allowed) {
    return NextResponse.json(
      { error: "You can only manage meals for your assigned dining hall." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const cutoffIso = resolveCutoffUtcIso({
    cutoff_local: parsed.data.cutoff_local,
    cutoff_at: parsed.data.cutoff_at,
  });

  if (!cutoffIso) {
    return NextResponse.json(
      { error: "Invalid cutoff date/time." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const { data: hallExists } = await supabase
    .from("dining_halls")
    .select("id")
    .eq("id", parsed.data.hall_id)
    .single();

  if (!hallExists) {
    return NextResponse.json(
      { error: "Selected dining hall does not exist." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  const { data: created, error: insertError } = await supabase
    .from("meals")
    .insert({
      hall_id: parsed.data.hall_id,
      meal_date: parsed.data.meal_date,
      meal_type: parsed.data.meal_type,
      main_course: parsed.data.main_course,
      sides: parsed.data.sides,
      dietary_tags: parsed.data.dietary_tags,
      cutoff_at: cutoffIso,
      created_by: profile.id,
    })
    .select(
      "id, hall_id, meal_date, meal_type, main_course, sides, dietary_tags, cutoff_at, created_by, created_at, updated_at"
    )
    .single();

  if (insertError) {
    if (insertError.code === "23505") {
      return NextResponse.json(
        {
          error:
            "A meal already exists for this dining hall, date, and meal slot. Edit the existing meal instead.",
          code: "DUPLICATE_MEAL",
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }
    if (insertError.code === "42501") {
      return NextResponse.json(
        { error: "You do not have permission to create meals for this hall." },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }
    return NextResponse.json(
      { error: "Failed to create meal." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  const serverNow = new Date().toISOString();
  return NextResponse.json(
    {
      server_now: serverNow,
      meal: {
        ...created,
        is_locked: isMealLockedAt(created.cutoff_at, serverNow),
      },
    },
    { status: 201, headers: NO_STORE_HEADERS }
  );
}
