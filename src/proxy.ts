import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { UserRole } from "@/lib/config";
import { getSupabasePublicEnv } from "@/lib/supabase/env";
import type { Database } from "@/types/database";

const ROLE_HOME_PATH: Record<UserRole, string> = {
  STUDENT: "/student",
  HALL_ADMIN: "/admin",
  SUPER_ADMIN: "/super-admin",
};

function isPathOrSubpath(pathname: string, basePath: string): boolean {
  return pathname === basePath || pathname.startsWith(`${basePath}/`);
}

function redirectWithCookies(
  targetUrl: URL,
  sourceResponse: NextResponse
): NextResponse {
  const redirectResponse = NextResponse.redirect(targetUrl);
  sourceResponse.cookies.getAll().forEach((cookie) => {
    redirectResponse.cookies.set(cookie);
  });
  return redirectResponse;
}

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });
  const { url, anonKey } = getSupabasePublicEnv();

  const supabase = createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          supabaseResponse.cookies.set(name, value, options);
        });
      },
    },
  });

  const { pathname, searchParams } = request.nextUrl;

  // Always verify identity with getUser() — never trust getSession() or client metadata.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // API routes handle their own 401/403 JSON responses; proxy only refreshes cookies.
  if (isPathOrSubpath(pathname, "/api")) {
    return supabaseResponse;
  }

  const isLoginRoute = isPathOrSubpath(pathname, "/login");
  const isStudentRoute = isPathOrSubpath(pathname, "/student");
  const isAdminRoute = isPathOrSubpath(pathname, "/admin");
  const isSuperAdminRoute = isPathOrSubpath(pathname, "/super-admin");
  const isRootRoute = pathname === "/";

  if (!user) {
    if (isStudentRoute || isAdminRoute || isSuperAdminRoute || isRootRoute) {
      const loginUrl = new URL("/login", request.url);
      if (!isRootRoute) {
        loginUrl.searchParams.set("next", pathname);
      }
      return redirectWithCookies(loginUrl, supabaseResponse);
    }
    return supabaseResponse;
  }

  // Only look up profile when routing decision depends on role or hall scope.
  if (
    isRootRoute ||
    isLoginRoute ||
    isStudentRoute ||
    isAdminRoute ||
    isSuperAdminRoute
  ) {
    const { data: profile } = await supabase
      .from("users")
      .select("role, managed_hall_id")
      .eq("id", user.id)
      .single();

    if (!profile) {
      if (!isLoginRoute) {
        const loginUrl = new URL("/login", request.url);
        loginUrl.searchParams.set("error", "profile_missing");
        return redirectWithCookies(loginUrl, supabaseResponse);
      }
      return supabaseResponse;
    }

    const homePath = ROLE_HOME_PATH[profile.role];

    if (isRootRoute || isLoginRoute) {
      return redirectWithCookies(
        new URL(homePath, request.url),
        supabaseResponse
      );
    }

    if (isStudentRoute && profile.role !== "STUDENT") {
      return redirectWithCookies(
        new URL(homePath, request.url),
        supabaseResponse
      );
    }

    if (isSuperAdminRoute && profile.role !== "SUPER_ADMIN") {
      return redirectWithCookies(
        new URL(homePath, request.url),
        supabaseResponse
      );
    }

    if (isAdminRoute) {
      if (profile.role === "STUDENT") {
        return redirectWithCookies(
          new URL("/student", request.url),
          supabaseResponse
        );
      }
      if (profile.role === "HALL_ADMIN") {
        const requestedHallId = searchParams.get("hallId");
        if (
          requestedHallId &&
          requestedHallId !== profile.managed_hall_id
        ) {
          return redirectWithCookies(
            new URL("/admin", request.url),
            supabaseResponse
          );
        }
      }
    }
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
