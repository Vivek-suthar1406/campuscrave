import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import type { UserRole } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

export type AuthProfile = Pick<
  Database["public"]["Tables"]["users"]["Row"],
  | "id"
  | "email"
  | "full_name"
  | "roll_number"
  | "role"
  | "default_hall_id"
  | "managed_hall_id"
>;

export interface AuthContext {
  supabase: Awaited<ReturnType<typeof createClient>>;
  authUser: User;
  profile: AuthProfile;
}

export const ROLE_HOME_PATH: Record<UserRole, string> = {
  STUDENT: "/student",
  HALL_ADMIN: "/admin",
  SUPER_ADMIN: "/super-admin",
};

/**
 * Verifies the caller via Supabase Auth `getUser()` (never `getSession()`)
 * and loads authorization fields (`role`, hall IDs) exclusively from `public.users`.
 */
export async function getCurrentAuthProfile(): Promise<AuthContext | null> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return null;
  }

  const { data: profile, error: profileError } = await supabase
    .from("users")
    .select(
      "id, email, full_name, roll_number, role, default_hall_id, managed_hall_id"
    )
    .eq("id", user.id)
    .single();

  if (profileError || !profile) {
    return null;
  }

  return { supabase, authUser: user, profile };
}

/**
 * Server Component guard: redirects unauthenticated users to /login
 * and users without an allowed role to their own role home page.
 */
export async function requireRole(
  allowedRoles: readonly UserRole[]
): Promise<AuthContext> {
  const ctx = await getCurrentAuthProfile();
  if (!ctx) {
    redirect("/login");
  }

  if (!allowedRoles.includes(ctx.profile.role)) {
    redirect(ROLE_HOME_PATH[ctx.profile.role]);
  }

  return ctx;
}

export type ApiAuthResult =
  | { ok: true; context: AuthContext }
  | { ok: false; response: NextResponse<{ error: string }> };

/**
 * Route Handler guard: returns HTTP 401/403 JSON responses for API routes.
 */
export async function requireApiRole(
  allowedRoles: readonly UserRole[]
): Promise<ApiAuthResult> {
  const ctx = await getCurrentAuthProfile();
  if (!ctx) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      ),
    };
  }

  if (!allowedRoles.includes(ctx.profile.role)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "You do not have permission to perform this action." },
        { status: 403 }
      ),
    };
  }

  return { ok: true, context: ctx };
}

export type HallAccessResult =
  | { allowed: true; hallId: string | null }
  | { allowed: false; reason: "FORBIDDEN_ROLE" | "FORBIDDEN_HALL" };

/**
 * Enforces hall-level scoping:
 * - SUPER_ADMIN: any hall (or null for all halls)
 * - HALL_ADMIN: strictly own managed_hall_id
 * - STUDENT: never allowed
 */
export function resolveAuthorizedHallId(
  profile: AuthProfile,
  requestedHallId?: string | null
): HallAccessResult {
  if (profile.role === "SUPER_ADMIN") {
    return { allowed: true, hallId: requestedHallId || null };
  }

  if (profile.role === "HALL_ADMIN") {
    if (!profile.managed_hall_id) {
      return { allowed: false, reason: "FORBIDDEN_HALL" };
    }
    if (requestedHallId && requestedHallId !== profile.managed_hall_id) {
      return { allowed: false, reason: "FORBIDDEN_HALL" };
    }
    return { allowed: true, hallId: profile.managed_hall_id };
  }

  return { allowed: false, reason: "FORBIDDEN_ROLE" };
}
