import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AdminDashboard } from "@/components/admin/admin-dashboard";
import { AppShell } from "@/components/app-shell";
import { fetchHallDashboardData } from "@/lib/admin-data";
import { requireRole, resolveAuthorizedHallId } from "@/lib/auth";

interface AdminPageProps {
  searchParams: Promise<{ hallId?: string }>;
}

async function AdminContent({ searchParams }: AdminPageProps) {
  // Never cache meals, headcounts, waste logs, or server_now across requests.
  await connection();

  const { supabase, profile } = await requireRole([
    "HALL_ADMIN",
    "SUPER_ADMIN",
  ]);
  const params = await searchParams;
  const hallAccess = resolveAuthorizedHallId(profile, params.hallId);

  if (!hallAccess.allowed) {
    redirect("/admin");
  }

  const { data: halls } = await supabase
    .from("dining_halls")
    .select("id, name, code, location")
    .order("name", { ascending: true });

  const hallList = halls ?? [];
  const activeHall =
    hallList.find((h) => h.id === hallAccess.hallId) ??
    (profile.role === "SUPER_ADMIN" ? hallList[0] ?? null : null);

  const overview = activeHall
    ? await fetchHallDashboardData(supabase, activeHall.id)
    : null;

  return (
    <AppShell
      profile={profile}
      hallLabel={activeHall ? activeHall.name : null}
      activeNav="admin"
    >
      <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {activeHall?.name ?? "Dining Hall"} Dashboard
            </h1>
            <p className="text-sm text-slate-600">
              Monitor live headcounts, log post-meal waste, and manage menus.
              {activeHall?.location ? ` · ${activeHall.location}` : ""}
            </p>
          </div>

          {profile.role === "SUPER_ADMIN" && hallList.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-slate-500 mr-1">
                Hall:
              </span>
              {hallList.map((hall) => {
                const isSelected = activeHall?.id === hall.id;
                return (
                  <Link
                    key={hall.id}
                    href={`/admin?hallId=${hall.id}`}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                      isSelected
                        ? "bg-emerald-600 text-white"
                        : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {hall.name}
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {activeHall && overview ? (
          <AdminDashboard
            key={activeHall.id}
            hallName={activeHall.name}
            initialOverview={overview}
          />
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
            No dining hall is assigned to this account.
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function AdminPage(props: AdminPageProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 p-6">
          <div className="mx-auto max-w-6xl space-y-4">
            <div className="h-10 w-64 animate-pulse rounded-xl bg-slate-200/70" />
            <div className="h-72 animate-pulse rounded-2xl bg-slate-200/70" />
          </div>
        </div>
      }
    >
      <AdminContent searchParams={props.searchParams} />
    </Suspense>
  );
}
