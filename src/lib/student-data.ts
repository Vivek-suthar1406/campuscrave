import type { AuthProfile } from "@/lib/auth";
import {
  APP_TIMEZONE,
  addCalendarDays,
  getTodayDateString,
  isMealLockedAt,
  type MealType,
  type RsvpStatus,
} from "@/lib/config";
import type { createClient } from "@/lib/supabase/server";

export interface StudentHallSummary {
  id: string;
  name: string;
  code: string;
  location: string | null;
}

export interface StudentMealCard {
  id: string;
  hall_id: string;
  hall_name: string;
  hall_code: string;
  meal_date: string;
  meal_type: MealType;
  main_course: string;
  sides: string;
  dietary_tags: string[];
  cutoff_at: string;
  is_locked: boolean;
}

export interface StudentRsvpRecord {
  id: string;
  meal_id: string;
  hall_id: string;
  hall_name: string;
  hall_code: string;
  meal_date: string;
  meal_type: MealType;
  status: RsvpStatus;
  updated_at: string;
  main_course: string;
  sides: string;
  dietary_tags: string[];
  cutoff_at: string;
}

export interface StudentFeedPayload {
  server_now: string;
  timezone: string;
  today_date: string;
  tomorrow_date: string;
  default_hall_id: string | null;
  halls: StudentHallSummary[];
  upcoming_meals: StudentMealCard[];
  history: StudentRsvpRecord[];
}

export async function fetchStudentFeedData(
  supabase: Awaited<ReturnType<typeof createClient>>,
  profile: AuthProfile
): Promise<StudentFeedPayload> {
  const serverNow = new Date().toISOString();
  const todayDate = getTodayDateString(new Date(serverNow), APP_TIMEZONE);
  const tomorrowDate = addCalendarDays(todayDate, 1);

  const [hallsResult, mealsResult, rsvpsResult] = await Promise.all([
    supabase
      .from("dining_halls")
      .select("id, name, code, location")
      .order("name", { ascending: true }),
    supabase
      .from("meals")
      .select(
        "id, hall_id, meal_date, meal_type, main_course, sides, dietary_tags, cutoff_at"
      )
      .gte("meal_date", todayDate)
      .lte("meal_date", tomorrowDate)
      .order("meal_date", { ascending: true })
      .order("meal_type", { ascending: true }),
    supabase
      .from("meal_rsvps")
      .select(
        "id, meal_id, hall_id, meal_date, meal_type, status, updated_at, meals(main_course, sides, dietary_tags, cutoff_at), dining_halls(name, code)"
      )
      .eq("student_id", profile.id)
      .order("meal_date", { ascending: false }),
  ]);

  const halls: StudentHallSummary[] = hallsResult.data ?? [];
  const hallMap = new Map(halls.map((h) => [h.id, h]));

  const upcomingMeals: StudentMealCard[] = (mealsResult.data ?? []).map((m) => {
    const hall = hallMap.get(m.hall_id);
    return {
      ...m,
      hall_name: hall?.name ?? "Unknown Hall",
      hall_code: hall?.code ?? "",
      is_locked: isMealLockedAt(m.cutoff_at, serverNow),
    };
  });

  const history: StudentRsvpRecord[] = (rsvpsResult.data ?? []).map((r) => {
    const mealJoin = Array.isArray(r.meals) ? r.meals[0] : r.meals;
    const hallJoin = Array.isArray(r.dining_halls)
      ? r.dining_halls[0]
      : r.dining_halls;
    const fallbackHall = hallMap.get(r.hall_id);

    return {
      id: r.id,
      meal_id: r.meal_id,
      hall_id: r.hall_id,
      hall_name: hallJoin?.name ?? fallbackHall?.name ?? "Unknown Hall",
      hall_code: hallJoin?.code ?? fallbackHall?.code ?? "",
      meal_date: r.meal_date,
      meal_type: r.meal_type,
      status: r.status,
      updated_at: r.updated_at,
      main_course: mealJoin?.main_course ?? "",
      sides: mealJoin?.sides ?? "",
      dietary_tags: mealJoin?.dietary_tags ?? [],
      cutoff_at: mealJoin?.cutoff_at ?? r.updated_at,
    };
  });

  return {
    server_now: serverNow,
    timezone: APP_TIMEZONE,
    today_date: todayDate,
    tomorrow_date: tomorrowDate,
    default_hall_id: profile.default_hall_id,
    halls,
    upcoming_meals: upcomingMeals,
    history,
  };
}
