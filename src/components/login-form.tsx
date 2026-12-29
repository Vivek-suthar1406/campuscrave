"use client";

import { useActionState, useState } from "react";
import { AlertCircle, Loader2, LogIn } from "lucide-react";
import { signInAction, type LoginActionState } from "@/app/actions/auth";

export interface DemoCredentialHint {
  label: string;
  role: string;
  email: string;
  password: string;
}

interface LoginFormProps {
  initialError?: string | null;
  demoCredentials?: DemoCredentialHint[];
}

const initialState: LoginActionState = { error: null };

export function LoginForm({ initialError, demoCredentials }: LoginFormProps) {
  const [state, formAction, isPending] = useActionState(
    signInAction,
    initialState
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const displayedError = state.error ?? initialError ?? null;

  return (
    <div className="space-y-6">
      <form action={formAction} className="space-y-4">
        {displayedError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
          >
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
            <span>{displayedError}</span>
          </div>
        )}

        <div className="space-y-1.5">
          <label
            htmlFor="email"
            className="block text-sm font-medium text-slate-700"
          >
            Campus email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@campuscrave.local"
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="password"
            className="block text-sm font-medium text-slate-700"
          >
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
          />
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
        >
          {isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Signing in...</span>
            </>
          ) : (
            <>
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>Sign in</span>
            </>
          )}
        </button>
      </form>

      {demoCredentials && demoCredentials.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-amber-900">
            Demo quick-fill accounts
          </p>
          <div className="grid grid-cols-1 gap-2">
            {demoCredentials.map((cred) => (
              <button
                key={cred.email}
                type="button"
                onClick={() => {
                  setEmail(cred.email);
                  setPassword(cred.password);
                }}
                className="flex w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-amber-200 bg-white px-3 py-2 text-left transition-colors hover:border-amber-400 hover:bg-amber-50 cursor-pointer"
              >
                <span className="text-xs font-semibold text-slate-900 shrink-0">
                  {cred.label}
                </span>
                <span className="text-[11px] text-slate-500 truncate">
                  {cred.role}
                </span>
              </button>
            ))}
          </div>
          <p className="text-[11px] text-amber-800">
            Click a role to prefill credentials, then press Sign in.
          </p>
        </div>
      )}
    </div>
  );
}
