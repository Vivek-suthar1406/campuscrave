import { Suspense } from "react";
import { connection } from "next/server";
import { AppShell } from "@/components/app-shell";
import { StudentPortal } from "@/components/student/student-portal";
import { requireRole } from "@/lib/auth";
import { fetchStudentFeedData } from "@/lib/student-data";

async function StudentContent() {
  // Never cache upcoming menus, RSVPs, or server_now across requests.
  await connection();

  const { supabase, profile } = await requireRole(["STUDENT"]);
  const feed = await fetchStudentFeedData(supabase, profile);
  const homeHall = feed.halls.find((h) => h.id === profile.default_hall_id);

  return (
    <AppShell
      profile={profile}
      hallLabel={homeHall ? `Home: ${homeHall.name}` : null}
      activeNav="student"
    >
      <div className="space-y-4">
        <div className="space-y-0.5">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Meal Planner
          </h1>
          <p className="text-xs sm:text-sm text-slate-600">
            Pick your dining hall before cutoff or opt out to help reduce food
            waste.
          </p>
        </div>

        <StudentPortal initialFeed={feed} />
      </div>
    </AppShell>
  );
}

export default function StudentPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 p-4 sm:p-6">
          <div className="mx-auto max-w-6xl space-y-4">
            <div className="h-10 w-48 animate-pulse rounded-xl bg-slate-200/70" />
            <div className="h-64 animate-pulse rounded-2xl bg-slate-200/70" />
          </div>
        </div>
      }
    >
      <StudentContent />
    </Suspense>
  );
}
