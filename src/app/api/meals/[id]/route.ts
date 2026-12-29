import { NextResponse, type NextRequest } from "next/server";
import { connection } from "next/server";
import { requireApiRole, resolveAuthorizedHallId } from "@/lib/auth";
import { isMealLockedAt } from "@/lib/config";
import {
  resolveCutoffUtcIso,
  updateMealSchema,
  uuidSchema,
} from "@/lib/validation";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  await connection();

  const auth = await requireApiRole(["HALL_ADMIN", "SUPER_ADMIN"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "Invalid meal ID." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const { supabase, profile } = auth.context;

  const { data: existing, error: fetchError } = await supabase
    .from("meals")
    .select("id, hall_id")
    .eq("id", id)
    .single();

  if (fetchError || !existing) {
    return NextResponse.json(
      { error: "Meal not found." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  // Always authorize against the DB row's hall_id, never client payload.
  const hallAccess = resolveAuthorizedHallId(profile, existing.hall_id);
  if (!hallAccess.allowed) {
    return NextResponse.json(
      { error: "You can only update meals for your assigned dining hall." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = updateMealSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Invalid meal update data.",
        issues: parsed.error.issues,
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const updatePayload: {
    main_course?: string;
    sides?: string;
    dietary_tags?: string[];
    cutoff_at?: string;
  } = {};

  if (parsed.data.main_course !== undefined) {
    updatePayload.main_course = parsed.data.main_course;
  }
  if (parsed.data.sides !== undefined) {
    updatePayload.sides = parsed.data.sides;
  }
  if (parsed.data.dietary_tags !== undefined) {
    updatePayload.dietary_tags = parsed.data.dietary_tags;
  }
  if (parsed.data.cutoff_local !== undefined || parsed.data.cutoff_at !== undefined) {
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
    updatePayload.cutoff_at = cutoffIso;
  }

  const { data: updated, error: updateError } = await supabase
    .from("meals")
    .update(updatePayload)
    .eq("id", id)
    .select(
      "id, hall_id, meal_date, meal_type, main_course, sides, dietary_tags, cutoff_at, created_by, created_at, updated_at"
    )
    .single();

  if (updateError) {
    if (updateError.code === "23505") {
      return NextResponse.json(
        {
          error: "A meal already exists for this dining hall, date, and meal slot.",
          code: "DUPLICATE_MEAL",
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }
    if (updateError.code === "42501") {
      return NextResponse.json(
        { error: "You do not have permission to update this meal." },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }
    return NextResponse.json(
      { error: "Failed to update meal." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  const serverNow = new Date().toISOString();
  return NextResponse.json(
    {
      server_now: serverNow,
      meal: {
        ...updated,
        is_locked: isMealLockedAt(updated.cutoff_at, serverNow),
      },
    },
    { headers: NO_STORE_HEADERS }
  );
}
