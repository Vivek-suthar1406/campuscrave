import { Suspense } from "react";
import { redirect } from "next/navigation";
import { UtensilsCrossed } from "lucide-react";
import {
  LoginForm,
  type DemoCredentialHint,
} from "@/components/login-form";
import { getCurrentAuthProfile, ROLE_HOME_PATH } from "@/lib/auth";
import { SHOW_DEMO_CREDENTIALS } from "@/lib/config";

interface LoginPageProps {
  searchParams: Promise<{ error?: string }>;
}

function getDemoCredentials(): DemoCredentialHint[] | undefined {
  if (!SHOW_DEMO_CREDENTIALS) {
    return undefined;
  }

  const demoPassword = process.env.SEED_DEMO_PASSWORD || "CampusCrave!2026";
  return [
    {
      label: "Student (North)",
      role: "student1@campuscrave.local",
      email: "student1@campuscrave.local",
      password: demoPassword,
    },
    {
      label: "Hall Admin (North)",
      role: "admin.north@campuscrave.local",
      email: "admin.north@campuscrave.local",
      password: demoPassword,
    },
    {
      label: "Hall Admin (South)",
      role: "admin.south@campuscrave.local",
      email: "admin.south@campuscrave.local",
      password: demoPassword,
    },
    {
      label: "Super Admin",
      role: "superadmin@campuscrave.local",
      email: "superadmin@campuscrave.local",
      password: demoPassword,
    },
  ];
}

async function LoginContent({ searchParams }: LoginPageProps) {
  const ctx = await getCurrentAuthProfile();
  if (ctx) {
    redirect(ROLE_HOME_PATH[ctx.profile.role]);
  }

  const params = await searchParams;
  const initialError =
    params.error === "profile_missing"
      ? "Your account profile is missing. Contact a campus administrator."
      : null;

  return (
    <LoginForm
      initialError={initialError}
      demoCredentials={getDemoCredentials()}
    />
  );
}

export default function LoginPage(props: LoginPageProps) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-slate-50 to-amber-50/40 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-8 space-y-6">
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
            <UtensilsCrossed className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            CampusCrave
          </h1>
          <p className="text-sm text-slate-500">
            Sign in to plan your hostel meals or manage dining hall demand.
          </p>
        </div>

        <Suspense
          fallback={
            <div className="h-48 animate-pulse rounded-xl bg-slate-100" />
          }
        >
          <LoginContent searchParams={props.searchParams} />
        </Suspense>
      </div>
    </div>
  );
}
