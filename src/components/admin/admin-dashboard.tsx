"use client";

import { useCallback, useMemo, useState } from "react";
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Loader2,
  Lock,
  LockOpen,
  RefreshCw,
  Scale,
  UserCheck,
  UserPlus,
  UserX,
  Utensils,
} from "lucide-react";
import { AdminCharts } from "@/components/admin/admin-charts";
import { MenuManager } from "@/components/admin/menu-manager";
import {
  computeWeightedWastePct,
  type AdminMealOverview,
  type HallDashboardPayload,
} from "@/lib/admin-data";
import {
  MEAL_LABELS,
  formatMealDateLabel,
  formatZonedDateTime,
} from "@/lib/config";

interface AdminDashboardProps {
  hallName: string;
  initialOverview: HallDashboardPayload;
}

type AdminTab = "headcounts" | "menus" | "analytics";

export function AdminDashboard({
  hallName,
  initialOverview,
}: AdminDashboardProps) {
  const [overview, setOverview] = useState<HallDashboardPayload>(initialOverview);
  const [activeTab, setActiveTab] = useState<AdminTab>("headcounts");
  const [filterMode, setFilterMode] = useState<"today_upcoming" | "all">(
    "today_upcoming"
  );
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Inline waste-logging drawer state
  const [loggingMealId, setLoggingMealId] = useState<string | null>(null);
  const [preparedInput, setPreparedInput] = useState<string>("");
  const [wastedInput, setWastedInput] = useState<string>("");
  const [notesInput, setNotesInput] = useState<string>("");
  const [isSavingWaste, setIsSavingWaste] = useState(false);
  const [wasteError, setWasteError] = useState<string | null>(null);
  const [wasteSuccess, setWasteSuccess] = useState<string | null>(null);

  const refreshOverview = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const res = await fetch(
        `/api/admin/overview?hallId=${encodeURIComponent(overview.hall_id)}`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const next = (await res.json()) as HallDashboardPayload;
      setOverview(next);
    } finally {
      setIsRefreshing(false);
    }
  }, [overview.hall_id]);

  const visibleHeadcountMeals = useMemo(() => {
    if (filterMode === "all") return overview.meals;
    return overview.meals.filter((m) => m.meal_date >= overview.today_date);
  }, [overview.meals, overview.today_date, filterMode]);

  function openWasteForm(meal: AdminMealOverview) {
    setWasteError(null);
    setWasteSuccess(null);
    setLoggingMealId(meal.id);
    setPreparedInput(
      meal.waste_log ? String(meal.waste_log.prepared_kg) : ""
    );
    setWastedInput(meal.waste_log ? String(meal.waste_log.wasted_kg) : "");
    setNotesInput(meal.waste_log?.notes ?? "");
  }

  function closeWasteForm() {
    setLoggingMealId(null);
    setWasteError(null);
  }

  const previewPrepared = Number(preparedInput);
  const previewWasted = Number(wastedInput);
  const hasValidPreview =
    preparedInput.trim() !== "" &&
    wastedInput.trim() !== "" &&
    Number.isFinite(previewPrepared) &&
    Number.isFinite(previewWasted) &&
    previewPrepared >= 0 &&
    previewWasted >= 0 &&
    previewWasted <= previewPrepared;
  const previewPct = hasValidPreview
    ? computeWeightedWastePct(previewWasted, previewPrepared)
    : null;

  async function submitWasteLog(e: React.FormEvent, meal: AdminMealOverview) {
    e.preventDefault();
    setWasteError(null);
    setWasteSuccess(null);

    const prepared = Number(preparedInput);
    const wasted = Number(wastedInput);
    if (!Number.isFinite(prepared) || !Number.isFinite(wasted)) {
      setWasteError("Enter valid numeric weights in kg.");
      return;
    }
    if (prepared < 0 || wasted < 0) {
      setWasteError("Weights cannot be negative.");
      return;
    }
    if (wasted > prepared) {
      setWasteError("Wasted weight cannot exceed prepared weight.");
      return;
    }

    setIsSavingWaste(true);
    try {
      const res = await fetch("/api/waste-logs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          meal_id: meal.id,
          prepared_kg: prepared,
          wasted_kg: wasted,
          notes: notesInput.trim() || null,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        waste_log?: { waste_pct: number };
      };
      if (!res.ok) {
        setWasteError(json.error ?? "Failed to save waste log.");
        return;
      }

      setWasteSuccess(
        `Logged waste for ${MEAL_LABELS[meal.meal_type]} (${formatMealDateLabel(meal.meal_date)}): ${json.waste_log?.waste_pct.toFixed(2) ?? "0.00"}%`
      );
      setLoggingMealId(null);
      await refreshOverview();
    } catch {
      setWasteError("Network error while saving waste log.");
    } finally {
      setIsSavingWaste(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* KPI strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Meals Logged (7d)</p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            {overview.summary.meals_logged}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Weighted Waste %</p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-amber-700">
            {overview.summary.weighted_waste_pct.toFixed(2)}%
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Wasted / Prepared</p>
          <p className="mt-1 text-lg sm:text-xl font-bold tracking-tight text-slate-900">
            {overview.summary.total_wasted_kg.toFixed(1)}{" "}
            <span className="text-xs font-normal text-slate-500">
              / {overview.summary.total_prepared_kg.toFixed(1)} kg
            </span>
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Guest Switches (7d)</p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-emerald-700">
            {overview.summary.total_guest_switches}
          </p>
        </div>
      </div>

      {/* Tabs + Refresh */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200">
        <div className="flex items-center gap-0.5 sm:gap-1 min-w-0">
          <button
            type="button"
            onClick={() => setActiveTab("headcounts")}
            className={`inline-flex items-center gap-1 sm:gap-1.5 border-b-2 px-2 sm:px-3 py-2.5 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === "headcounts"
                ? "border-emerald-600 text-emerald-700"
                : "border-transparent text-slate-500 hover:text-slate-900"
            }`}
          >
            <ClipboardList className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">Headcounts</span>
            <span className="hidden sm:inline">Headcounts &amp; Waste</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("menus")}
            className={`inline-flex items-center gap-1 sm:gap-1.5 border-b-2 px-2 sm:px-3 py-2.5 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === "menus"
                ? "border-emerald-600 text-emerald-700"
                : "border-transparent text-slate-500 hover:text-slate-900"
            }`}
          >
            <Utensils className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">Menus</span>
            <span className="hidden sm:inline">Manage Menus</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("analytics")}
            className={`inline-flex items-center gap-1 sm:gap-1.5 border-b-2 px-2 sm:px-3 py-2.5 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === "analytics"
                ? "border-emerald-600 text-emerald-700"
                : "border-transparent text-slate-500 hover:text-slate-900"
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" aria-hidden="true" />
            <span>Analytics</span>
          </button>
        </div>

        <button
          type="button"
          onClick={refreshOverview}
          disabled={isRefreshing}
          className="mb-1 inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>

      {activeTab === "headcounts" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-500">
              Server clock: {formatZonedDateTime(overview.server_now)} IST ·
              Resident vs. Guest split updates live.
            </p>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={() => setFilterMode("today_upcoming")}
                className={`rounded-md px-2.5 py-1 transition-colors cursor-pointer ${
                  filterMode === "today_upcoming"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Today &amp; Upcoming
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
                Last 7 Days
              </button>
            </div>
          </div>

          {wasteSuccess && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{wasteSuccess}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {visibleHeadcountMeals.map((meal) => {
              const isOpenForm = loggingMealId === meal.id;
              return (
                <article
                  key={meal.id}
                  className={`rounded-2xl border bg-white p-4 shadow-xs space-y-3 ${
                    meal.is_locked
                      ? "border-amber-200/90"
                      : "border-slate-200"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-slate-500">
                          {formatMealDateLabel(meal.meal_date)}
                        </span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                          {MEAL_LABELS[meal.meal_type]}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900">
                        {meal.main_course}
                      </h3>
                    </div>

                    {meal.is_locked ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        FINALIZED
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                        <LockOpen className="h-3 w-3" aria-hidden="true" />
                        OPEN
                      </span>
                    )}
                  </div>

                  {/* Headcount Breakdown */}
                  <div className="grid grid-cols-4 gap-2 rounded-xl bg-slate-50 p-3 text-center">
                    <div>
                      <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                        Total In
                      </p>
                      <p className="text-lg font-bold text-slate-900">
                        {meal.headcount.opt_in_total}
                      </p>
                    </div>
                    <div>
                      <p className="inline-flex items-center justify-center gap-0.5 text-[10px] font-medium uppercase tracking-wide text-emerald-700">
                        <UserCheck className="h-3 w-3" aria-hidden="true" />
                        Res
                      </p>
                      <p className="text-lg font-bold text-emerald-700">
                        {meal.headcount.resident_opt_in}
                      </p>
                    </div>
                    <div>
                      <p className="inline-flex items-center justify-center gap-0.5 text-[10px] font-medium uppercase tracking-wide text-sky-700">
                        <UserPlus className="h-3 w-3" aria-hidden="true" />
                        Guest
                      </p>
                      <p className="text-lg font-bold text-sky-700">
                        {meal.headcount.guest_opt_in}
                      </p>
                    </div>
                    <div>
                      <p className="inline-flex items-center justify-center gap-0.5 text-[10px] font-medium uppercase tracking-wide text-rose-700">
                        <UserX className="h-3 w-3" aria-hidden="true" />
                        Out
                      </p>
                      <p className="text-lg font-bold text-rose-700">
                        {meal.headcount.opt_out_total}
                      </p>
                    </div>
                  </div>

                  {/* Waste Summary / Action */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs">
                    {meal.waste_log ? (
                      <div className="text-slate-700">
                        Waste logged:{" "}
                        <span className="font-semibold text-slate-900">
                          {meal.waste_log.wasted_kg.toFixed(2)} /{" "}
                          {meal.waste_log.prepared_kg.toFixed(2)} kg
                        </span>{" "}
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                          {meal.waste_log.waste_pct.toFixed(2)}%
                        </span>
                      </div>
                    ) : (
                      <span className="text-slate-500">
                        {meal.is_locked
                          ? "No waste logged yet"
                          : `Locks at ${formatZonedDateTime(meal.cutoff_at)} IST`}
                      </span>
                    )}

                    {meal.is_locked && (
                      <button
                        type="button"
                        onClick={() =>
                          isOpenForm ? closeWasteForm() : openWasteForm(meal)
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-amber-400 hover:bg-amber-50 hover:text-amber-900 cursor-pointer"
                      >
                        <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {isOpenForm
                            ? "Close"
                            : meal.waste_log
                              ? "Update Waste"
                              : "Log Waste"}
                        </span>
                      </button>
                    )}
                  </div>

                  {/* Inline Waste Form */}
                  {isOpenForm && meal.is_locked && (
                    <form
                      onSubmit={(e) => submitWasteLog(e, meal)}
                      className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 space-y-3"
                    >
                      {wasteError && (
                        <div
                          role="alert"
                          className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs text-rose-800"
                        >
                          <AlertCircle
                            className="h-3.5 w-3.5 mt-0.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>{wasteError}</span>
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <label
                            htmlFor={`prep-${meal.id}`}
                            className="block text-[11px] font-medium text-slate-700"
                          >
                            Prepared (kg)
                          </label>
                          <input
                            id={`prep-${meal.id}`}
                            type="number"
                            step="0.01"
                            min="0"
                            required
                            value={preparedInput}
                            onChange={(e) => setPreparedInput(e.target.value)}
                            placeholder="50.0"
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                          />
                        </div>
                        <div className="space-y-1">
                          <label
                            htmlFor={`waste-${meal.id}`}
                            className="block text-[11px] font-medium text-slate-700"
                          >
                            Wasted (kg)
                          </label>
                          <input
                            id={`waste-${meal.id}`}
                            type="number"
                            step="0.01"
                            min="0"
                            required
                            value={wastedInput}
                            onChange={(e) => setWastedInput(e.target.value)}
                            placeholder="4.5"
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor={`notes-${meal.id}`}
                          className="block text-[11px] font-medium text-slate-700"
                        >
                          Notes (optional)
                        </label>
                        <input
                          id={`notes-${meal.id}`}
                          type="text"
                          maxLength={500}
                          value={notesInput}
                          onChange={(e) => setNotesInput(e.target.value)}
                          placeholder="e.g., Extra rice remained at closing."
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-600">
                          Calculated waste:{" "}
                          <strong className="text-slate-900">
                            {previewPct !== null
                              ? `${previewPct.toFixed(2)}%`
                              : "—"}
                          </strong>
                        </span>
                        <button
                          type="submit"
                          disabled={isSavingWaste}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                        >
                          {isSavingWaste && (
                            <Loader2
                              className="h-3.5 w-3.5 animate-spin"
                              aria-hidden="true"
                            />
                          )}
                          <span>Save Log</span>
                        </button>
                      </div>
                    </form>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === "menus" && (
        <MenuManager
          hallId={overview.hall_id}
          hallName={hallName}
          initialMeals={overview.meals}
          initialServerNow={overview.server_now}
          defaultDate={overview.today_date}
          onMealsChanged={refreshOverview}
        />
      )}

      {activeTab === "analytics" && (
        <AdminCharts
          dailyTrend={overview.daily_waste_trend}
          topDishes={overview.top_wasted_dishes}
        />
      )}
    </div>
  );
}
