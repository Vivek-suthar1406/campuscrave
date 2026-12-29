"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  History,
  Loader2,
  Lock,
  RefreshCw,
  Utensils,
  XCircle,
} from "lucide-react";
import {
  MEAL_LABELS,
  MEAL_TYPES,
  URGENT_CUTOFF_MS,
  formatMealDateLabel,
  formatZonedDateTime,
  type MealType,
  type RsvpStatus,
} from "@/lib/config";
import type {
  StudentFeedPayload,
  StudentMealCard,
  StudentRsvpRecord,
} from "@/lib/student-data";

interface StudentPortalProps {
  initialFeed: StudentFeedPayload;
}

const MEAL_ORDER: Record<MealType, number> = {
  BREAKFAST: 0,
  LUNCH: 1,
  SNACKS: 2,
  DINNER: 3,
};

function formatCountdown(remainingMs: number): string {
  if (remainingMs <= 0) return "Closed";
  const totalSeconds = Math.floor(remainingMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m ${String(seconds).padStart(2, "0")}s`;
}

function getSlotKey(mealDate: string, mealType: MealType): string {
  return `${mealDate}|${mealType}`;
}

export function StudentPortal({ initialFeed }: StudentPortalProps) {
  const [feed, setFeed] = useState<StudentFeedPayload>(initialFeed);
  const [activeTab, setActiveTab] = useState<"upcoming" | "history">("upcoming");
  const [selectedDay, setSelectedDay] = useState<string>(initialFeed.today_date);

  // Sync live clock to server_now offset without hydration mismatch.
  const serverOffsetRef = useRef<number>(0);
  const [nowMs, setNowMs] = useState<number>(() =>
    Date.parse(initialFeed.server_now)
  );

  useEffect(() => {
    serverOffsetRef.current =
      Date.parse(feed.server_now) - Date.now();
  }, [feed.server_now]);

  useEffect(() => {
    const tick = () => {
      setNowMs(Date.now() + serverOffsetRef.current);
    };
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, []);

  const [pendingSlotKey, setPendingSlotKey] = useState<string | null>(null);
  const [slotError, setSlotError] = useState<Record<string, string>>({});
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const applyServerNow = useCallback((serverNowIso: string) => {
    const serverMs = Date.parse(serverNowIso);
    serverOffsetRef.current = serverMs - Date.now();
    setNowMs(serverMs);
  }, []);

  const syncFromServer = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const res = await fetch("/api/student/feed", { cache: "no-store" });
      if (!res.ok) return;
      const nextFeed = (await res.json()) as StudentFeedPayload;
      setFeed(nextFeed);
      applyServerNow(nextFeed.server_now);
    } finally {
      setIsRefreshing(false);
    }
  }, [applyServerNow]);

  // Index current student RSVPs by (meal_date|meal_type)
  const rsvpBySlot = useMemo(() => {
    const map = new Map<string, StudentRsvpRecord>();
    for (const rsvp of feed.history) {
      map.set(getSlotKey(rsvp.meal_date, rsvp.meal_type), rsvp);
    }
    return map;
  }, [feed.history]);

  // Group meals for a given date by slot
  const mealsByDay = useMemo(() => {
    const byDay = new Map<string, Map<MealType, StudentMealCard[]>>();
    for (const dateKey of [feed.today_date, feed.tomorrow_date]) {
      byDay.set(dateKey, new Map());
    }
    for (const meal of feed.upcoming_meals) {
      if (!byDay.has(meal.meal_date)) {
        byDay.set(meal.meal_date, new Map());
      }
      const daySlots = byDay.get(meal.meal_date)!;
      const list = daySlots.get(meal.meal_type) ?? [];
      list.push(meal);
      daySlots.set(meal.meal_type, list);
    }
    // Sort halls with student's home hall first, then alphabetically
    for (const daySlots of byDay.values()) {
      for (const list of daySlots.values()) {
        list.sort((a, b) => {
          const aHome = a.hall_id === feed.default_hall_id ? -1 : 0;
          const bHome = b.hall_id === feed.default_hall_id ? -1 : 0;
          if (aHome !== bHome) return aHome - bHome;
          return a.hall_name.localeCompare(b.hall_name);
        });
      }
    }
    return byDay;
  }, [feed.upcoming_meals, feed.today_date, feed.tomorrow_date, feed.default_hall_id]);

  const sortedHistory = useMemo(() => {
    return [...feed.history].sort((a, b) => {
      if (a.meal_date !== b.meal_date) {
        return b.meal_date.localeCompare(a.meal_date);
      }
      return MEAL_ORDER[b.meal_type] - MEAL_ORDER[a.meal_type];
    });
  }, [feed.history]);

  function countOpenSlots(dateStr: string): number {
    const daySlots = mealsByDay.get(dateStr);
    if (!daySlots) return 0;
    let count = 0;
    for (const list of daySlots.values()) {
      if (list.some((m) => Date.parse(m.cutoff_at) > nowMs)) {
        count += 1;
      }
    }
    return count;
  }

  async function submitRsvp(
    slotKey: string,
    targetMeal: StudentMealCard,
    status: RsvpStatus
  ) {
    if (pendingSlotKey === slotKey) return;

    setPendingSlotKey(slotKey);
    setBannerSuccess(null);
    setSlotError((prev) => {
      const next = { ...prev };
      delete next[slotKey];
      return next;
    });

    try {
      const res = await fetch("/api/rsvps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          meal_id: targetMeal.id,
          status,
        }),
      });

      const json = (await res.json()) as {
        error?: string;
        code?: string;
        server_now?: string;
      };

      if (!res.ok) {
        setSlotError((prev) => ({
          ...prev,
          [slotKey]: json.error ?? "Could not update RSVP.",
        }));
        // Always re-sync server state on rejection (e.g., CUTOFF_PASSED).
        await syncFromServer();
        return;
      }

      if (json.server_now) {
        applyServerNow(json.server_now);
      }

      await syncFromServer();

      setBannerSuccess(
        status === "OPT_IN"
          ? `Opted in to ${targetMeal.hall_name} for ${MEAL_LABELS[targetMeal.meal_type]}.`
          : `Opted out of ${MEAL_LABELS[targetMeal.meal_type]}.`
      );
    } catch {
      setSlotError((prev) => ({
        ...prev,
        [slotKey]: "Network error. Please try again.",
      }));
    } finally {
      setPendingSlotKey(null);
    }
  }

  const activeDaySlots = mealsByDay.get(selectedDay) ?? new Map();
  const orderedSlots = MEAL_TYPES.filter((slot) =>
    (activeDaySlots.get(slot)?.length ?? 0) > 0
  );

  return (
    <div className="space-y-4">
      {/* Main Tabs + Sync Button */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-0">
        <div className="flex items-center gap-0.5 sm:gap-1 min-w-0">
          <button
            type="button"
            onClick={() => setActiveTab("upcoming")}
            className={`inline-flex items-center gap-1 sm:gap-1.5 border-b-2 px-2 sm:px-3 py-2.5 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === "upcoming"
                ? "border-emerald-600 text-emerald-700"
                : "border-transparent text-slate-500 hover:text-slate-900"
            }`}
          >
            <Utensils className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">Upcoming</span>
            <span className="hidden sm:inline">Upcoming Menus</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className={`inline-flex items-center gap-1 sm:gap-1.5 border-b-2 px-2 sm:px-3 py-2.5 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === "history"
                ? "border-emerald-600 text-emerald-700"
                : "border-transparent text-slate-500 hover:text-slate-900"
            }`}
          >
            <History className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" aria-hidden="true" />
            <span>My History</span>
            <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] sm:text-[11px] font-medium text-slate-600">
              {sortedHistory.length}
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={syncFromServer}
          disabled={isRefreshing}
          className="mb-1 inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
          title="Refresh menus and server clock"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          <span className="hidden sm:inline">Sync</span>
        </button>
      </div>

      {bannerSuccess && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{bannerSuccess}</span>
        </div>
      )}

      {activeTab === "upcoming" ? (
        <div className="space-y-5">
          {/* Today / Tomorrow Switcher */}
          <div className="grid grid-cols-2 gap-2">
            {[
              { date: feed.today_date, label: "Today" },
              { date: feed.tomorrow_date, label: "Tomorrow" },
            ].map(({ date, label }) => {
              const isSelected = selectedDay === date;
              const openCount = countOpenSlots(date);
              return (
                <button
                  key={date}
                  type="button"
                  onClick={() => setSelectedDay(date)}
                  className={`flex flex-col items-start rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? "border-emerald-600 bg-emerald-600 text-white shadow-xs"
                      : "border-slate-200 bg-white text-slate-700 hover:border-emerald-300"
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{label}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        isSelected
                          ? "bg-white/20 text-white"
                          : openCount > 0
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {openCount} open
                    </span>
                  </div>
                  <span
                    className={`text-[11px] mt-0.5 ${
                      isSelected ? "text-emerald-50" : "text-slate-500"
                    }`}
                  >
                    {formatMealDateLabel(date)}
                  </span>
                </button>
              );
            })}
          </div>

          {orderedSlots.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-12 text-center space-y-2">
              <Utensils
                className="mx-auto h-6 w-6 text-slate-300"
                aria-hidden="true"
              />
              <p className="text-sm font-medium text-slate-700">
                No menus published for this day yet.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {orderedSlots.map((mealType) => {
                const slotMeals = (activeDaySlots.get(mealType) ??
                  []) as StudentMealCard[];
                const slotKey = getSlotKey(selectedDay, mealType);
                const currentRsvp = rsvpBySlot.get(slotKey) ?? null;
                const isSlotPending = pendingSlotKey === slotKey;
                const errorText = slotError[slotKey] ?? null;

                // Representative countdown for slot (earliest open cutoff, else first cutoff)
                const openMeals = slotMeals.filter(
                  (m) => Date.parse(m.cutoff_at) > nowMs
                );
                const isSlotLocked = openMeals.length === 0;
                const earliestCutoffMs = Math.min(
                  ...slotMeals.map((m) => Date.parse(m.cutoff_at))
                );
                const remainingMs = earliestCutoffMs - nowMs;
                const isUrgent =
                  !isSlotLocked &&
                  remainingMs > 0 &&
                  remainingMs < URGENT_CUTOFF_MS;

                // Deterministic Opt-Out target:
                // 1) currently opted-in open meal -> 2) default hall open meal -> 3) first open meal
                const optOutTarget: StudentMealCard | null =
                  openMeals.find((m) => m.id === currentRsvp?.meal_id) ??
                  openMeals.find((m) => m.hall_id === feed.default_hall_id) ??
                  openMeals[0] ??
                  null;

                const isOptedOut = currentRsvp?.status === "OPT_OUT";
                const isOptedIn = currentRsvp?.status === "OPT_IN";
                const isGuestSwitch =
                  isOptedIn &&
                  currentRsvp.hall_id !== feed.default_hall_id;

                return (
                  <section
                    key={slotKey}
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3.5"
                  >
                    {/* Slot Header */}
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-bold tracking-tight text-slate-900">
                          {MEAL_LABELS[mealType]}
                        </h2>

                        {isOptedIn ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                            <Check className="h-3 w-3" aria-hidden="true" />
                            OPTED IN — {currentRsvp.hall_name}
                            {isGuestSwitch ? " (Guest)" : ""}
                          </span>
                        ) : isOptedOut ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-800">
                            <XCircle className="h-3 w-3" aria-hidden="true" />
                            OPTED OUT
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                            NO RESPONSE
                          </span>
                        )}
                      </div>

                      {/* Countdown / Lock Pill */}
                      {isSlotLocked ? (
                        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700">
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                          LOCKED
                        </span>
                      ) : isUrgent ? (
                        <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-amber-300 bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900">
                          <AlertTriangle
                            className="h-3.5 w-3.5 text-rose-600 animate-pulse"
                            aria-hidden="true"
                          />
                          Closes in {formatCountdown(remainingMs)}
                        </span>
                      ) : (
                        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          Closes in {formatCountdown(remainingMs)}
                        </span>
                      )}
                    </div>

                    {isUrgent && (
                      <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                        <AlertTriangle
                          className="h-4 w-4 text-rose-600 shrink-0"
                          aria-hidden="true"
                        />
                        <span>
                          Under 1 hour left! Confirm or switch your dining hall
                          before{" "}
                          {formatZonedDateTime(
                            new Date(earliestCutoffMs).toISOString()
                          )}{" "}
                          IST.
                        </span>
                      </div>
                    )}

                    {errorText && (
                      <div
                        role="alert"
                        className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
                      >
                        <AlertCircle
                          className="h-4 w-4 mt-0.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>{errorText}</span>
                      </div>
                    )}

                    {/* 3 Dining Hall Cards */}
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                      {slotMeals.map((meal) => {
                        const isCardLocked = Date.parse(meal.cutoff_at) <= nowMs;
                        const isSelectedHall =
                          isOptedIn && currentRsvp?.hall_id === meal.hall_id;
                        const isHomeHall =
                          meal.hall_id === feed.default_hall_id;
                        const disabled =
                          isCardLocked || isSlotPending || isSelectedHall;

                        return (
                          <article
                            key={meal.id}
                            className={`flex flex-col justify-between rounded-xl border p-3.5 transition-colors space-y-3 ${
                              isSelectedHall
                                ? "border-emerald-500 bg-emerald-50/50 ring-1 ring-emerald-500/20"
                                : "border-slate-200 bg-slate-50/40"
                            }`}
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
                                  {meal.hall_name}
                                </span>
                                {isHomeHall && (
                                  <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                                    Home
                                  </span>
                                )}
                              </div>

                              <h3 className="text-sm font-semibold text-slate-900 leading-snug">
                                {meal.main_course}
                              </h3>
                              {meal.sides && (
                                <p className="text-xs text-slate-600 leading-relaxed">
                                  {meal.sides}
                                </p>
                              )}

                              {meal.dietary_tags.length > 0 && (
                                <div className="flex flex-wrap gap-1 pt-1">
                                  {meal.dietary_tags.map((tag) => (
                                    <span
                                      key={tag}
                                      className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600"
                                    >
                                      {tag}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>

                            <button
                              type="button"
                              disabled={disabled}
                              onClick={() => submitRsvp(slotKey, meal, "OPT_IN")}
                              className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                                isSelectedHall
                                  ? "bg-emerald-600 text-white cursor-default"
                                  : isCardLocked || isSlotPending
                                    ? "border border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed"
                                    : "border border-emerald-600 bg-white text-emerald-700 hover:bg-emerald-600 hover:text-white cursor-pointer"
                              }`}
                            >
                              {isSlotPending && !isSelectedHall ? (
                                <Loader2
                                  className="h-3.5 w-3.5 animate-spin"
                                  aria-hidden="true"
                                />
                              ) : isSelectedHall ? (
                                <>
                                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Selected</span>
                                </>
                              ) : isCardLocked ? (
                                <>
                                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Locked</span>
                                </>
                              ) : isOptedIn ? (
                                <span>Switch Here</span>
                              ) : (
                                <span>Opt In</span>
                              )}
                            </button>
                          </article>
                        );
                      })}
                    </div>

                    {/* Deterministic Opt Out Footer */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                      <span className="text-[11px] text-slate-500">
                        Cutoff: {formatZonedDateTime(new Date(earliestCutoffMs).toISOString())} IST
                      </span>
                      <button
                        type="button"
                        disabled={
                          isSlotLocked ||
                          !optOutTarget ||
                          isSlotPending ||
                          isOptedOut
                        }
                        onClick={() =>
                          optOutTarget &&
                          submitRsvp(slotKey, optOutTarget, "OPT_OUT")
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-400 cursor-pointer"
                      >
                        {isSlotPending ? (
                          <Loader2
                            className="h-3.5 w-3.5 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>{isOptedOut ? "Opted Out" : "Opt Out"}</span>
                      </button>
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* My History Tab */
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          {sortedHistory.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <History
                className="mx-auto h-6 w-6 text-slate-300"
                aria-hidden="true"
              />
              <p className="text-sm font-medium text-slate-700">
                No meal responses recorded yet.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {sortedHistory.map((item) => {
                const isGuest =
                  item.status === "OPT_IN" &&
                  item.hall_id !== feed.default_hall_id;
                return (
                  <div
                    key={item.id}
                    className="flex flex-col gap-1.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-slate-500">
                          {formatMealDateLabel(item.meal_date)}
                        </span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                          {MEAL_LABELS[item.meal_type]}
                        </span>
                        <span className="text-xs font-medium text-slate-700">
                          {item.hall_name}
                          {isGuest ? " · Guest" : ""}
                        </span>
                      </div>
                      {item.main_course && (
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {item.main_course}
                        </p>
                      )}
                    </div>

                    <div className="shrink-0">
                      {item.status === "OPT_IN" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                          <Check className="h-3 w-3" aria-hidden="true" />
                          OPTED IN
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-800">
                          <XCircle className="h-3 w-3" aria-hidden="true" />
                          OPTED OUT
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
