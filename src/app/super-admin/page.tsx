import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, Building2 } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { HallComparisonChart } from "@/components/super-admin/hall-comparison-chart";
import { fetchSuperAdminOverviewData } from "@/lib/admin-data";
import { requireRole } from "@/lib/auth";
import { formatMealDateLabel } from "@/lib/config";

async function SuperAdminContent() {
  // Never cache cross-hall KPIs or headcounts across requests.
  await connection();

  const { supabase, profile } = await requireRole(["SUPER_ADMIN"]);
  const overview = await fetchSuperAdminOverviewData(supabase);

  return (
    <AppShell profile={profile} hallLabel="All Halls" activeNav="super-admin">
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Campus Dining Overview
          </h1>
          <p className="text-sm text-slate-600">
            Cross-hall summary for {formatMealDateLabel(overview.window_from)}{" "}
            onward ({overview.timezone}).
          </p>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-xs font-medium text-slate-500">
              Total Meals Logged
            </p>
            <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
              {overview.kpis.total_meals_logged}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-xs font-medium text-slate-500">
              Weighted Avg Waste %
            </p>
            <p className="mt-1 text-2xl font-bold tracking-tight text-amber-700">
              {overview.kpis.weighted_waste_pct.toFixed(2)}%
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-xs font-medium text-slate-500">
              Wasted / Prepared
            </p>
            <p className="mt-1 text-lg sm:text-xl font-bold tracking-tight text-slate-900">
              {overview.kpis.total_wasted_kg.toFixed(1)}{" "}
              <span className="text-xs font-normal text-slate-500">
                / {overview.kpis.total_prepared_kg.toFixed(1)} kg
              </span>
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-xs font-medium text-slate-500">
              Guest-Switch Volume
            </p>
            <p className="mt-1 text-2xl font-bold tracking-tight text-sky-700">
              {overview.kpis.total_guest_switches}
            </p>
            <p className="text-[11px] text-slate-500">
              of {overview.kpis.total_opt_in} total opt-ins
            </p>
          </div>
        </div>

        {/* Comparison Bar Chart */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 min-w-0">
          <div className="space-y-0.5">
            <h2 className="text-base font-semibold text-slate-900">
              Dining Hall Waste Comparison
            </h2>
            <p className="text-xs text-slate-500">
              Weighted waste percentage per hall (SUM wasted ÷ SUM prepared).
            </p>
          </div>
          <HallComparisonChart halls={overview.halls} />
        </section>

        {/* Per-Hall Links */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {overview.halls.map((hall) => (
            <Link
              key={hall.hall_id}
              href={`/admin?hallId=${hall.hall_id}`}
              className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-all hover:border-emerald-300 hover:shadow-sm space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                  <Building2 className="h-4 w-4" aria-hidden="true" />
                </span>
                <ArrowRight
                  className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-emerald-600"
                  aria-hidden="true"
                />
              </div>

              <div>
                <h2 className="font-semibold text-slate-900">
                  {hall.hall_name}
                </h2>
                <p className="text-xs text-slate-500">
                  {hall.location ?? hall.hall_code} · Capacity {hall.capacity}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-xs">
                <div>
                  <p className="text-slate-500">Waste %</p>
                  <p className="font-bold text-amber-700">
                    {hall.waste_pct.toFixed(2)}%
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Logged</p>
                  <p className="font-bold text-slate-900">
                    {hall.meals_logged}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Guests</p>
                  <p className="font-bold text-sky-700">
                    {hall.guest_opt_in}
                  </p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </AppShell>
  );
}

export default function SuperAdminPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 p-6">
          <div className="mx-auto max-w-6xl h-64 animate-pulse rounded-2xl bg-slate-200/70" />
        </div>
      }
    >
      <SuperAdminContent />
    </Suspense>
  );
}
