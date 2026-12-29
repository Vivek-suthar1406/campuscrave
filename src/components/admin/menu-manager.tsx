"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Loader2,
  Lock,
  LockOpen,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Utensils,
} from "lucide-react";
import {
  APP_TIMEZONE,
  DEFAULT_CUTOFF_RULES,
  DIETARY_TAG_OPTIONS,
  MEAL_LABELS,
  MEAL_TYPES,
  formatMealDateLabel,
  formatZonedDateTime,
  getDefaultCutoffLocalInput,
  utcIsoToZonedDateTimeLocal,
  type MealType,
} from "@/lib/config";
import type { Meal } from "@/types/database";

export interface AdminMealItem extends Meal {
  is_locked: boolean;
}

interface MenuManagerProps {
  hallId: string;
  hallName: string;
  initialMeals: AdminMealItem[];
  initialServerNow: string;
  defaultDate: string;
  onMealsChanged?: () => void;
}

const MEAL_ORDER: Record<MealType, number> = {
  BREAKFAST: 0,
  LUNCH: 1,
  SNACKS: 2,
  DINNER: 3,
};

function formatCutoffRuleHint(mealType: MealType): string {
  const rule = DEFAULT_CUTOFF_RULES[mealType];
  const hh = String(rule.hour).padStart(2, "0");
  const mm = String(rule.minute).padStart(2, "0");
  const dayText = rule.dayOffset === -1 ? "previous day" : "same day";
  return `Default: ${hh}:${mm} ${dayText} (${APP_TIMEZONE})`;
}

export function MenuManager({
  hallId,
  hallName,
  initialMeals,
  initialServerNow,
  defaultDate,
  onMealsChanged,
}: MenuManagerProps) {
  const [meals, setMeals] = useState<AdminMealItem[]>(initialMeals);
  const [serverNow, setServerNow] = useState<string>(initialServerNow);
  const [filterMode, setFilterMode] = useState<"upcoming" | "all">("upcoming");
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Form state
  const [editingMeal, setEditingMeal] = useState<AdminMealItem | null>(null);
  const [mealDate, setMealDate] = useState<string>(defaultDate);
  const [mealType, setMealType] = useState<MealType>("DINNER");
  const [mainCourse, setMainCourse] = useState<string>("");
  const [sides, setSides] = useState<string>("");
  const [dietaryTags, setDietaryTags] = useState<string[]>(["Veg"]);
  const [cutoffLocal, setCutoffLocal] = useState<string>(() =>
    getDefaultCutoffLocalInput(defaultDate, "DINNER")
  );
  const [cutoffManuallyEdited, setCutoffManuallyEdited] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const visibleMeals = useMemo(() => {
    const filtered =
      filterMode === "upcoming"
        ? meals.filter((m) => m.meal_date >= defaultDate)
        : meals;

    return [...filtered].sort((a, b) => {
      if (a.meal_date !== b.meal_date) {
        return filterMode === "upcoming"
          ? a.meal_date.localeCompare(b.meal_date)
          : b.meal_date.localeCompare(a.meal_date);
      }
      return MEAL_ORDER[a.meal_type] - MEAL_ORDER[b.meal_type];
    });
  }, [meals, filterMode, defaultDate]);

  function resetFormToCreate() {
    setEditingMeal(null);
    setMealDate(defaultDate);
    setMealType("DINNER");
    setMainCourse("");
    setSides("");
    setDietaryTags(["Veg"]);
    setCutoffLocal(getDefaultCutoffLocalInput(defaultDate, "DINNER"));
    setCutoffManuallyEdited(false);
  }

  function handleDateChange(nextDate: string) {
    setMealDate(nextDate);
    if (!editingMeal && !cutoffManuallyEdited) {
      setCutoffLocal(getDefaultCutoffLocalInput(nextDate, mealType));
    }
  }

  function handleSlotChange(nextType: MealType) {
    setMealType(nextType);
    if (!editingMeal && !cutoffManuallyEdited) {
      setCutoffLocal(getDefaultCutoffLocalInput(mealDate, nextType));
    }
  }

  function handleResetCutoffToDefault() {
    setCutoffLocal(getDefaultCutoffLocalInput(mealDate, mealType));
    setCutoffManuallyEdited(false);
  }

  function toggleTag(tag: string) {
    setDietaryTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  }

  function startEditing(meal: AdminMealItem) {
    setErrorMsg(null);
    setSuccessMsg(null);
    setEditingMeal(meal);
    setMealDate(meal.meal_date);
    setMealType(meal.meal_type);
    setMainCourse(meal.main_course);
    setSides(meal.sides);
    setDietaryTags(meal.dietary_tags);
    setCutoffLocal(utcIsoToZonedDateTimeLocal(meal.cutoff_at, APP_TIMEZONE));
    setCutoffManuallyEdited(true);
  }

  async function refreshMeals() {
    setIsRefreshing(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/meals?hallId=${encodeURIComponent(hallId)}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as {
        error?: string;
        server_now?: string;
        meals?: AdminMealItem[];
      };
      if (!res.ok) {
        setErrorMsg(json.error ?? "Failed to refresh meals.");
        return;
      }
      if (json.meals) setMeals(json.meals);
      if (json.server_now) setServerNow(json.server_now);
    } catch {
      setErrorMsg("Network error while refreshing meals.");
    } finally {
      setIsRefreshing(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSaving(true);

    try {
      if (editingMeal) {
        const res = await fetch(`/api/meals/${encodeURIComponent(editingMeal.id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            main_course: mainCourse,
            sides,
            dietary_tags: dietaryTags,
            cutoff_local: cutoffLocal,
          }),
        });
        const json = (await res.json()) as {
          error?: string;
          server_now?: string;
          meal?: AdminMealItem;
        };

        if (!res.ok || !json.meal) {
          setErrorMsg(json.error ?? "Could not update meal.");
          return;
        }

        setMeals((prev) =>
          prev.map((m) => (m.id === json.meal!.id ? json.meal! : m))
        );
        if (json.server_now) setServerNow(json.server_now);
        setSuccessMsg(
          `Updated ${MEAL_LABELS[json.meal.meal_type]} for ${formatMealDateLabel(json.meal.meal_date)}.`
        );
        resetFormToCreate();
        onMealsChanged?.();
      } else {
        const res = await fetch("/api/meals", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            hall_id: hallId,
            meal_date: mealDate,
            meal_type: mealType,
            main_course: mainCourse,
            sides,
            dietary_tags: dietaryTags,
            cutoff_local: cutoffLocal,
          }),
        });
        const json = (await res.json()) as {
          error?: string;
          server_now?: string;
          meal?: AdminMealItem;
        };

        if (!res.ok || !json.meal) {
          setErrorMsg(json.error ?? "Could not create meal.");
          return;
        }

        setMeals((prev) => [...prev, json.meal!]);
        if (json.server_now) setServerNow(json.server_now);
        setSuccessMsg(
          `Created ${MEAL_LABELS[json.meal.meal_type]} for ${formatMealDateLabel(json.meal.meal_date)}.`
        );
        resetFormToCreate();
        onMealsChanged?.();
      }
    } catch {
      setErrorMsg("Network error while saving meal.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[380px_1fr] items-start">
      {/* Create / Edit Meal Form */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {editingMeal ? "Edit Meal" : "Add Meal"}
            </h2>
            <p className="text-xs text-slate-500">{hallName}</p>
          </div>
          {editingMeal && (
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                resetFormToCreate();
              }}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 underline cursor-pointer"
            >
              Cancel edit
            </button>
          )}
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
          >
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800"
          >
            <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="meal_date"
                className="block text-xs font-medium text-slate-700"
              >
                Meal date
              </label>
              <input
                id="meal_date"
                type="date"
                required
                disabled={Boolean(editingMeal)}
                value={mealDate}
                onChange={(e) => handleDateChange(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="meal_type"
                className="block text-xs font-medium text-slate-700"
              >
                Meal slot
              </label>
              <select
                id="meal_type"
                disabled={Boolean(editingMeal)}
                value={mealType}
                onChange={(e) => handleSlotChange(e.target.value as MealType)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              >
                {MEAL_TYPES.map((slot) => (
                  <option key={slot} value={slot}>
                    {MEAL_LABELS[slot]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="main_course"
              className="block text-xs font-medium text-slate-700"
            >
              Main course
            </label>
            <input
              id="main_course"
              type="text"
              required
              minLength={2}
              maxLength={120}
              placeholder="e.g., Paneer Butter Masala"
              value={mainCourse}
              onChange={(e) => setMainCourse(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="sides"
              className="block text-xs font-medium text-slate-700"
            >
              Sides &amp; beverages
            </label>
            <input
              id="sides"
              type="text"
              maxLength={300}
              placeholder="e.g., Jeera Rice, Garlic Naan, Raita"
              value={sides}
              onChange={(e) => setSides(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-700">
              Dietary tags
            </span>
            <div className="flex flex-wrap gap-1.5">
              {DIETARY_TAG_OPTIONS.map((tag) => {
                const active = dietaryTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? "bg-emerald-600 text-white"
                        : "border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="cutoff_local"
                className="block text-xs font-medium text-slate-700"
              >
                RSVP cutoff ({APP_TIMEZONE})
              </label>
              <button
                type="button"
                onClick={handleResetCutoffToDefault}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 hover:text-emerald-800 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Use default</span>
              </button>
            </div>
            <input
              id="cutoff_local"
              type="datetime-local"
              required
              value={cutoffLocal}
              onChange={(e) => {
                setCutoffLocal(e.target.value);
                setCutoffManuallyEdited(true);
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
            <p className="text-[11px] text-slate-500">
              {formatCutoffRuleHint(mealType)}
            </p>
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
          >
            {isSaving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Saving...</span>
              </>
            ) : editingMeal ? (
              <>
                <Pencil className="h-4 w-4" aria-hidden="true" />
                <span>Save changes</span>
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Create meal</span>
              </>
            )}
          </button>
        </form>
      </section>

      {/* Meal List */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Scheduled Menus
            </h2>
            <p className="text-xs text-slate-500 inline-flex items-center gap-1.5 mt-0.5">
              <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                Server time: {formatZonedDateTime(serverNow)} IST
              </span>
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={() => setFilterMode("upcoming")}
                className={`rounded-md px-2.5 py-1 transition-colors cursor-pointer ${
                  filterMode === "upcoming"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Upcoming
              </button>
              <button
                type="button"
                onClick={() => setFilterMode("all")}
                className={`rounded-md px-2.5 py-1 transition-colors cursor-pointer ${
                  filterMode === "all"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                All recent
              </button>
            </div>

            <button
              type="button"
              onClick={refreshMeals}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
              title="Re-sync lock status from server clock"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </div>

        {visibleMeals.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 py-12 text-center space-y-2">
            <Utensils
              className="mx-auto h-6 w-6 text-slate-300"
              aria-hidden="true"
            />
            <p className="text-sm font-medium text-slate-700">
              No meals scheduled in this view
            </p>
            <p className="text-xs text-slate-500">
              Use the form to add a menu for {hallName}.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {visibleMeals.map((meal) => {
              const isEditingRow = editingMeal?.id === meal.id;
              return (
                <article
                  key={meal.id}
                  className={`flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between ${
                    isEditingRow ? "bg-emerald-50/50 -mx-2 px-2 rounded-xl" : ""
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-slate-500">
                        {formatMealDateLabel(meal.meal_date)}
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-slate-700">
                        {MEAL_LABELS[meal.meal_type]}
                      </span>
                      {meal.is_locked ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                          <Lock className="h-3 w-3" aria-hidden="true" />
                          LOCKED
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                          <LockOpen className="h-3 w-3" aria-hidden="true" />
                          OPEN
                        </span>
                      )}
                    </div>

                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {meal.main_course}
                    </p>
                    {meal.sides && (
                      <p className="text-xs text-slate-600">{meal.sides}</p>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {meal.dietary_tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600"
                        >
                          {tag}
                        </span>
                      ))}
                      <span className="text-[11px] text-slate-400">
                        · Cutoff {formatZonedDateTime(meal.cutoff_at)} IST
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => startEditing(meal)}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
