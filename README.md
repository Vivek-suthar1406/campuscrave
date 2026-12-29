# CampusCrave

Centralized hostel meal-planning and food-waste forecasting web app built with **Next.js (App Router, TypeScript, Tailwind CSS)**, **Supabase (PostgreSQL + Auth + RLS)**, **`recharts`**, **`lucide-react`**, **`zod`**, and **`date-fns`**.

## Key Features
- **Students (`/student`):** Browse Today & Tomorrow menus across all 3 dining halls (`North Hall`, `South Hall`, `Central Mess`), live countdowns synced to the server clock (urgent amber/red banner under 1 hour), one-tap **Opt In / Switch Here / Opt Out**, auto-locking at cutoff, and **My History**.
- **Hall Admins (`/admin`):** Live headcount breakdown (**Residents** vs. **Guests** switching from other halls vs. **Opt-Outs**) with `FINALIZED` badges once locked, post-meal waste logging (`prepared_kg`, `wasted_kg`, Postgres-generated `waste_pct`), daily menu & cutoff management, and 7-day weighted waste analytics charts (`recharts`).
- **Super Admin (`/super-admin`):** Cross-hall KPI cards (meals logged, weighted avg waste %, prepared vs. wasted kg, guest-switch volume), dining hall comparison bar chart, and direct links to inspect each hall in `/admin?hallId=...`.

## Tech Stack & Business Rules
- **Attendance model:** Opt-In default (only `OPT_IN` rows count toward kitchen headcount; `OPT_OUT` rows are tracked for analytics).
- **Meal slots:** `BREAKFAST`, `LUNCH`, `SNACKS`, `DINNER`.
- **Timezone:** All timestamps stored in UTC `timestamptz` and rendered/parsed in `APP_TIMEZONE` (`Asia/Kolkata` in `src/lib/config.ts`).
- **Default cutoffs:** Breakfast `22:00` previous day, Lunch `09:00`, Snacks `14:30`, Dinner `16:00` (editable per meal by admins).
- **Locking:** Computed dynamically everywhere (`serverNow >= meal.cutoff_at`) — no cron jobs required. Enforced atomically in PostgreSQL via `upsert_meal_rsvp`.
- **Next.js 16 note:** Uses `src/proxy.ts` (replacing `middleware.ts`) and `<Suspense>` + `connection()` with `cacheComponents: true` for fresh, uncached auth, menu, RSVP, headcount, and waste reads.

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and fill in your Supabase project credentials:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-public-key
   SUPABASE_SERVICE_ROLE_KEY=your-service-role-secret-key
   NEXT_PUBLIC_SHOW_DEMO_CREDENTIALS=true
   ```
   > **Security note:** Never expose `SUPABASE_SERVICE_ROLE_KEY` to the browser or prefix it with `NEXT_PUBLIC_`. Set `NEXT_PUBLIC_SHOW_DEMO_CREDENTIALS=false` in production to hide quick-fill demo login buttons on `/login`.

3. **Run database migrations (in order) in Supabase SQL Editor:**
   1. `supabase/migrations/0001_init.sql` — enums, 5 tables (`dining_halls`, `users`, `meals`, `meal_rsvps`, `waste_logs`), unique constraints, RLS policies, `upsert_meal_rsvp` RPC, explicit grants, locked-down `meal_headcounts` view, and `get_meal_headcounts` RPC.
   2. `supabase/migrations/0002_grants_and_headcounts.sql` — safe/idempotent patch migration for environments that ran an earlier `0001_init.sql` (explicit grants + `meal_headcounts` view lockdown + `get_meal_headcounts` RPC).

4. **Seed relative-date demo data (idempotent):**
   ```bash
   npm run seed
   ```
   Optional: override the demo password with `SEED_DEMO_PASSWORD` in `.env.local`.

5. **Run locally:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

## Demo Login Accounts
Default password (seeded by `scripts/seed.ts`): `CampusCrave!2026`

| Role | Email | Default Hall |
| --- | --- | --- |
| `SUPER_ADMIN` | `superadmin@campuscrave.local` | All Halls |
| `HALL_ADMIN` | `admin.north@campuscrave.local` | North Hall |
| `HALL_ADMIN` | `admin.south@campuscrave.local` | South Hall |
| `HALL_ADMIN` | `admin.central@campuscrave.local` | Central Mess |
| `STUDENT` | `student1@campuscrave.local` … `student10@campuscrave.local` | Distributed across all 3 halls |

## Useful Commands
- `npm run dev` — start local dev server
- `npm run lint` — run ESLint
- `npm run build` — verify TypeScript & production build
- `npm run seed` — run idempotent database seed

## Vercel Deployment Checklist
1. Push the repository to GitHub/GitLab (ensure `.env.local` is **not** committed).
2. Import the project in **Vercel** (Next.js App Router is auto-detected).
3. Add environment variables in Vercel Project Settings:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_SHOW_DEMO_CREDENTIALS` (`true` for demo preview, `false` for production)
   - *(Do not add `SUPABASE_SERVICE_ROLE_KEY` to Vercel unless a trusted server-only script needs it — the deployed app does not require it.)*
4. Ensure both SQL migrations (`0001_init.sql`, `0002_grants_and_headcounts.sql`) and `npm run seed` have been executed against the target Supabase project.
5. Deploy — `APP_TIMEZONE` defaults to `Asia/Kolkata` (`src/lib/config.ts`) and can be updated there if deploying for another campus timezone.
