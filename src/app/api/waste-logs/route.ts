import { NextResponse, type NextRequest } from "next/server";
import { connection } from "next/server";
import { requireApiRole, resolveAuthorizedHallId } from "@/lib/auth";
import { isMealLockedAt } from "@/lib/config";
import { upsertWasteLogSchema } from "@/lib/validation";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

export async function POST(request: NextRequest) {
  await connection();

  const auth = await requireApiRole(["HALL_ADMIN", "SUPER_ADMIN"]);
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

  const parsed = upsertWasteLogSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Invalid waste log data.",
        issues: parsed.error.issues,
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const { supabase, profile } = auth.context;

  // Derive hall_id and cutoff_at strictly from the DB meal row.
  const { data: meal, error: mealError } = await supabase
    .from("meals")
    .select("id, hall_id, cutoff_at")
    .eq("id", parsed.data.meal_id)
    .single();

  if (mealError || !meal) {
    return NextResponse.json(
      { error: "Meal not found.", code: "MEAL_NOT_FOUND" },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  const hallAccess = resolveAuthorizedHallId(profile, meal.hall_id);
  if (!hallAccess.allowed) {
    return NextResponse.json(
      { error: "You can only log waste for your assigned dining hall." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const serverNow = new Date().toISOString();
  if (!isMealLockedAt(meal.cutoff_at, serverNow)) {
    return NextResponse.json(
      {
        error: "Waste can only be logged after the meal cutoff has passed.",
        code: "MEAL_NOT_LOCKED",
      },
      { status: 409, headers: NO_STORE_HEADERS }
    );
  }

  // Note: DO NOT send waste_pct — it is a PostgreSQL generated column.
  const { data: wasteLog, error: upsertError } = await supabase
    .from("waste_logs")
    .upsert(
      {
        meal_id: meal.id,
        hall_id: meal.hall_id,
        prepared_kg: parsed.data.prepared_kg,
        wasted_kg: parsed.data.wasted_kg,
        notes: parsed.data.notes ? parsed.data.notes : null,
        logged_by: profile.id,
        logged_at: serverNow,
      },
      { onConflict: "meal_id" }
    )
    .select(
      "id, meal_id, hall_id, prepared_kg, wasted_kg, waste_pct, notes, logged_by, logged_at"
    )
    .single();

  if (upsertError || !wasteLog) {
    if (upsertError?.code === "42501") {
      return NextResponse.json(
        { error: "You do not have permission to log waste for this hall." },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }
    return NextResponse.json(
      { error: "Failed to save waste log." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    {
      server_now: serverNow,
      waste_log: {
        ...wasteLog,
        prepared_kg: Number(wasteLog.prepared_kg),
        wasted_kg: Number(wasteLog.wasted_kg),
        waste_pct: Number(wasteLog.waste_pct),
      },
    },
    { headers: NO_STORE_HEADERS }
  );
}
