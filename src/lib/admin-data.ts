import {
  APP_TIMEZONE,
  addCalendarDays,
  getTodayDateString,
  isMealLockedAt,
  type MealType,
} from "@/lib/config";
import type { createClient } from "@/lib/supabase/server";
import type { Meal, WasteLog } from "@/types/database";

export interface HeadcountSummary {
  opt_in_total: number;
  resident_opt_in: number;
  guest_opt_in: number;
  opt_out_total: number;
}

export interface AdminMealOverview extends Meal {
  is_locked: boolean;
  headcount: HeadcountSummary;
  waste_log: WasteLog | null;
}

export interface DailyWastePoint {
  date: string;
  label: string;
  prepared_kg: number;
  wasted_kg: number;
  waste_pct: number | null;
  meals_logged: number;
}

export interface DishWastePoint {
  dish: string;
  prepared_kg: number;
  wasted_kg: number;
  waste_pct: number;
  meals_logged: number;
}

export interface HallDashboardPayload {
  server_now: string;
  timezone: string;
  today_date: string;
  hall_id: string;
  meals: AdminMealOverview[];
  daily_waste_trend: DailyWastePoint[];
  top_wasted_dishes: DishWastePoint[];
  summary: {
    meals_logged: number;
    total_prepared_kg: number;
    total_wasted_kg: number;
    weighted_waste_pct: number;
    total_guest_switches: number;
  };
}

export interface HallComparisonRow {
  hall_id: string;
  hall_name: string;
  hall_code: string;
  location: string | null;
  capacity: number;
  meals_logged: number;
  prepared_kg: number;
  wasted_kg: number;
  waste_pct: number;
  resident_opt_in: number;
  guest_opt_in: number;
  opt_in_total: number;
  opt_out_total: number;
}

export interface SuperAdminOverviewPayload {
  server_now: string;
  timezone: string;
  window_from: string;
  window_to: string;
  kpis: {
    total_meals_logged: number;
    weighted_waste_pct: number;
    total_prepared_kg: number;
    total_wasted_kg: number;
    total_guest_switches: number;
    total_opt_in: number;
  };
  halls: HallComparisonRow[];
}

export function computeWeightedWastePct(
  totalWastedKg: number,
  totalPreparedKg: number
): number {
  if (totalPreparedKg <= 0 || !Number.isFinite(totalPreparedKg)) {
    return 0;
  }
  return Math.round((totalWastedKg / totalPreparedKg) * 10000) / 100;
}

function roundKg(value: number): number {
  return Math.round(value * 100) / 100;
}

function formatShortDayLabel(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "UTC",
    day: "2-digit",
    month: "short",
  }).format(dt);
}

const MEAL_ORDER: Record<MealType, number> = {
  BREAKFAST: 0,
  LUNCH: 1,
  SNACKS: 2,
  DINNER: 3,
};

export async function fetchHallDashboardData(
  supabase: Awaited<ReturnType<typeof createClient>>,
  hallId: string
): Promise<HallDashboardPayload> {
  const serverNow = new Date().toISOString();
  const todayDate = getTodayDateString(new Date(serverNow), APP_TIMEZONE);
  const dateFrom = addCalendarDays(todayDate, -6);

  const [mealsResult, headcountsResult, wasteResult] = await Promise.all([
    supabase
      .from("meals")
      .select(
        "id, hall_id, meal_date, meal_type, main_course, sides, dietary_tags, cutoff_at, created_by, created_at, updated_at"
      )
      .eq("hall_id", hallId)
      .gte("meal_date", dateFrom)
      .order("meal_date", { ascending: false })
      .order("meal_type", { ascending: true }),
    // Exclusively use get_meal_headcounts RPC (never the revoked view).
    supabase.rpc("get_meal_headcounts", {
      p_hall_id: hallId,
      p_date_from: dateFrom,
    }),
    supabase
      .from("waste_logs")
      .select(
        "id, meal_id, hall_id, prepared_kg, wasted_kg, waste_pct, notes, logged_by, logged_at"
      )
      .eq("hall_id", hallId),
  ]);

  const headcountByMealId = new Map<string, HeadcountSummary>();
  for (const hc of headcountsResult.data ?? []) {
    headcountByMealId.set(hc.meal_id, {
      opt_in_total: Number(hc.opt_in_total ?? 0),
      resident_opt_in: Number(hc.resident_opt_in ?? 0),
      guest_opt_in: Number(hc.guest_opt_in ?? 0),
      opt_out_total: Number(hc.opt_out_total ?? 0),
    });
  }

  const wasteByMealId = new Map<string, WasteLog>();
  for (const wl of wasteResult.data ?? []) {
    wasteByMealId.set(wl.meal_id, {
      ...wl,
      prepared_kg: Number(wl.prepared_kg),
      wasted_kg: Number(wl.wasted_kg),
      waste_pct: Number(wl.waste_pct),
    });
  }

  const meals: AdminMealOverview[] = (mealsResult.data ?? [])
    .map((meal) => ({
      ...meal,
      is_locked: isMealLockedAt(meal.cutoff_at, serverNow),
      headcount: headcountByMealId.get(meal.id) ?? {
        opt_in_total: 0,
        resident_opt_in: 0,
        guest_opt_in: 0,
        opt_out_total: 0,
      },
      waste_log: wasteByMealId.get(meal.id) ?? null,
    }))
    .sort((a, b) => {
      if (a.meal_date !== b.meal_date) {
        return b.meal_date.localeCompare(a.meal_date);
      }
      return MEAL_ORDER[a.meal_type] - MEAL_ORDER[b.meal_type];
    });

  // Daily weighted waste % trend (last 7 days in APP_TIMEZONE)
  const dailyBuckets = new Map<
    string,
    { prepared: number; wasted: number; count: number }
  >();
  for (let i = -6; i <= 0; i++) {
    dailyBuckets.set(addCalendarDays(todayDate, i), {
      prepared: 0,
      wasted: 0,
      count: 0,
    });
  }

  // Dish aggregation
  const dishBuckets = new Map<
    string,
    { prepared: number; wasted: number; count: number }
  >();

  let mealsLogged = 0;
  let totalPrepared = 0;
  let totalWasted = 0;
  let totalGuestSwitches = 0;

  for (const meal of meals) {
    totalGuestSwitches += meal.headcount.guest_opt_in;

    if (!meal.waste_log) continue;
    mealsLogged += 1;
    totalPrepared += meal.waste_log.prepared_kg;
    totalWasted += meal.waste_log.wasted_kg;

    const dayBucket = dailyBuckets.get(meal.meal_date);
    if (dayBucket) {
      dayBucket.prepared += meal.waste_log.prepared_kg;
      dayBucket.wasted += meal.waste_log.wasted_kg;
      dayBucket.count += 1;
    }

    const dishKey = meal.main_course.trim();
    const dishBucket = dishBuckets.get(dishKey) ?? {
      prepared: 0,
      wasted: 0,
      count: 0,
    };
    dishBucket.prepared += meal.waste_log.prepared_kg;
    dishBucket.wasted += meal.waste_log.wasted_kg;
    dishBucket.count += 1;
    dishBuckets.set(dishKey, dishBucket);
  }

  const dailyWasteTrend: DailyWastePoint[] = Array.from(
    dailyBuckets.entries()
  ).map(([date, b]) => ({
    date,
    label: formatShortDayLabel(date),
    prepared_kg: roundKg(b.prepared),
    wasted_kg: roundKg(b.wasted),
    waste_pct:
      b.count > 0 && b.prepared > 0
        ? computeWeightedWastePct(b.wasted, b.prepared)
        : null,
    meals_logged: b.count,
  }));

  const topWastedDishes: DishWastePoint[] = Array.from(dishBuckets.entries())
    .filter(([, b]) => b.prepared > 0)
    .map(([dish, b]) => ({
      dish,
      prepared_kg: roundKg(b.prepared),
      wasted_kg: roundKg(b.wasted),
      waste_pct: computeWeightedWastePct(b.wasted, b.prepared),
      meals_logged: b.count,
    }))
    .sort((a, b) => b.waste_pct - a.waste_pct)
    .slice(0, 5);

  return {
    server_now: serverNow,
    timezone: APP_TIMEZONE,
    today_date: todayDate,
    hall_id: hallId,
    meals,
    daily_waste_trend: dailyWasteTrend,
    top_wasted_dishes: topWastedDishes,
    summary: {
      meals_logged: mealsLogged,
      total_prepared_kg: roundKg(totalPrepared),
      total_wasted_kg: roundKg(totalWasted),
      weighted_waste_pct: computeWeightedWastePct(totalWasted, totalPrepared),
      total_guest_switches: totalGuestSwitches,
    },
  };
}

export async function fetchSuperAdminOverviewData(
  supabase: Awaited<ReturnType<typeof createClient>>
): Promise<SuperAdminOverviewPayload> {
  const serverNow = new Date().toISOString();
  const todayDate = getTodayDateString(new Date(serverNow), APP_TIMEZONE);
  const windowFrom = addCalendarDays(todayDate, -6);

  const [hallsResult, headcountsResult, mealsResult, wasteResult] =
    await Promise.all([
      supabase
        .from("dining_halls")
        .select("id, name, code, location, capacity")
        .order("name", { ascending: true }),
      // Exclusively use get_meal_headcounts RPC (never the revoked view).
      supabase.rpc("get_meal_headcounts", {
        p_date_from: windowFrom,
      }),
      supabase
        .from("meals")
        .select("id, hall_id, meal_date")
        .gte("meal_date", windowFrom),
      supabase
        .from("waste_logs")
        .select("meal_id, hall_id, prepared_kg, wasted_kg"),
    ]);

  const hallList = hallsResult.data ?? [];
  const windowMealIds = new Set((mealsResult.data ?? []).map((m) => m.id));

  const rowByHall = new Map<string, HallComparisonRow>();
  for (const h of hallList) {
    rowByHall.set(h.id, {
      hall_id: h.id,
      hall_name: h.name,
      hall_code: h.code,
      location: h.location,
      capacity: h.capacity,
      meals_logged: 0,
      prepared_kg: 0,
      wasted_kg: 0,
      waste_pct: 0,
      resident_opt_in: 0,
      guest_opt_in: 0,
      opt_in_total: 0,
      opt_out_total: 0,
    });
  }

  for (const hc of headcountsResult.data ?? []) {
    const row = rowByHall.get(hc.hall_id);
    if (!row) continue;
    row.resident_opt_in += Number(hc.resident_opt_in ?? 0);
    row.guest_opt_in += Number(hc.guest_opt_in ?? 0);
    row.opt_in_total += Number(hc.opt_in_total ?? 0);
    row.opt_out_total += Number(hc.opt_out_total ?? 0);
  }

  for (const wl of wasteResult.data ?? []) {
    if (!windowMealIds.has(wl.meal_id)) continue;
    const row = rowByHall.get(wl.hall_id);
    if (!row) continue;
    row.meals_logged += 1;
    row.prepared_kg += Number(wl.prepared_kg);
    row.wasted_kg += Number(wl.wasted_kg);
  }

  let totalMealsLogged = 0;
  let totalPrepared = 0;
  let totalWasted = 0;
  let totalGuestSwitches = 0;
  let totalOptIn = 0;

  const halls = Array.from(rowByHall.values()).map((row) => {
    totalMealsLogged += row.meals_logged;
    totalPrepared += row.prepared_kg;
    totalWasted += row.wasted_kg;
    totalGuestSwitches += row.guest_opt_in;
    totalOptIn += row.opt_in_total;

    return {
      ...row,
      prepared_kg: roundKg(row.prepared_kg),
      wasted_kg: roundKg(row.wasted_kg),
      waste_pct: computeWeightedWastePct(row.wasted_kg, row.prepared_kg),
    };
  });

  return {
    server_now: serverNow,
    timezone: APP_TIMEZONE,
    window_from: windowFrom,
    window_to: todayDate,
    kpis: {
      total_meals_logged: totalMealsLogged,
      weighted_waste_pct: computeWeightedWastePct(totalWasted, totalPrepared),
      total_prepared_kg: roundKg(totalPrepared),
      total_wasted_kg: roundKg(totalWasted),
      total_guest_switches: totalGuestSwitches,
      total_opt_in: totalOptIn,
    },
    halls,
  };
}
