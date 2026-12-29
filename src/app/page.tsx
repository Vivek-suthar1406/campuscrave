import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Loader2 } from "lucide-react";
import { getCurrentAuthProfile, ROLE_HOME_PATH } from "@/lib/auth";

async function RootRedirect() {
  const ctx = await getCurrentAuthProfile();
  if (!ctx) {
    return redirect("/login");
  }
  return redirect(ROLE_HOME_PATH[ctx.profile.role]);
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600 gap-2 text-sm">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          <span>Loading CampusCrave...</span>
        </div>
      }
    >
      <RootRedirect />
    </Suspense>
  );
}
