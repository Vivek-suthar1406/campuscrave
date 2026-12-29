import Link from "next/link";
import { LogOut, UtensilsCrossed } from "lucide-react";
import { signOutAction } from "@/app/actions/auth";
import type { AuthProfile } from "@/lib/auth";

interface AppShellProps {
  profile: AuthProfile;
  hallLabel?: string | null;
  activeNav?: "student" | "admin" | "super-admin";
  children: React.ReactNode;
}

const ROLE_LABELS: Record<AuthProfile["role"], string> = {
  STUDENT: "Student",
  HALL_ADMIN: "Hall Admin",
  SUPER_ADMIN: "Super Admin",
};

export function AppShell({
  profile,
  hallLabel,
  activeNav,
  children,
}: AppShellProps) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              className="flex items-center gap-2 font-semibold tracking-tight text-slate-900 shrink-0"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-xs">
                <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="text-base">CampusCrave</span>
            </Link>

            {hallLabel && (
              <span className="hidden sm:inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700 truncate">
                {hallLabel}
              </span>
            )}
          </div>

          <nav className="flex items-center gap-2 sm:gap-3 shrink-0">
            {profile.role === "SUPER_ADMIN" && (
              <div className="hidden sm:flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 text-xs font-medium">
                <Link
                  href="/super-admin"
                  className={`rounded-md px-2.5 py-1 transition-colors ${
                    activeNav === "super-admin"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Overview
                </Link>
                <Link
                  href="/admin"
                  className={`rounded-md px-2.5 py-1 transition-colors ${
                    activeNav === "admin"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Halls
                </Link>
              </div>
            )}

            <div className="hidden md:flex flex-col items-end leading-tight">
              <span className="text-xs font-medium text-slate-900">
                {profile.full_name}
              </span>
              <span className="text-[11px] text-slate-500">
                {ROLE_LABELS[profile.role]}
                {profile.roll_number ? ` · ${profile.roll_number}` : ""}
              </span>
            </div>

            <form action={signOutAction}>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </form>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        {children}
      </main>
    </div>
  );
}
