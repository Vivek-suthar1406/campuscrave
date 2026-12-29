import { NextResponse, type NextRequest } from "next/server";
import { connection } from "next/server";
import { fetchHallDashboardData } from "@/lib/admin-data";
import { requireApiRole, resolveAuthorizedHallId } from "@/lib/auth";
import { uuidSchema } from "@/lib/validation";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

export async function GET(request: NextRequest) {
  await connection();

  const auth = await requireApiRole(["HALL_ADMIN", "SUPER_ADMIN"]);
  if (!auth.ok) return auth.response;

  const { supabase, profile } = auth.context;
  const rawHallId = request.nextUrl.searchParams.get("hallId");

  let requestedHallId: string | null = null;
  if (rawHallId) {
    const parsed = uuidSchema.safeParse(rawHallId);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid hallId query parameter." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    requestedHallId = parsed.data;
  }

  const access = resolveAuthorizedHallId(profile, requestedHallId);
  if (!access.allowed) {
    return NextResponse.json(
      { error: "You can only access headcounts for your assigned dining hall." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  let effectiveHallId = access.hallId;
  if (!effectiveHallId) {
    const { data: firstHall } = await supabase
      .from("dining_halls")
      .select("id")
      .order("name", { ascending: true })
      .limit(1)
      .single();
    effectiveHallId = firstHall?.id ?? null;
  }

  if (!effectiveHallId) {
    return NextResponse.json(
      { error: "No dining hall found." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  const overview = await fetchHallDashboardData(supabase, effectiveHallId);
  return NextResponse.json(overview, { headers: NO_STORE_HEADERS });
}
