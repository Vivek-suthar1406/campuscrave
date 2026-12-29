# CampusCrave — MVP Execution Plan (Agent Build Spec)

## 1. Project Overview
Build **CampusCrave**, a centralized hostel meal-planning and demand-forecasting web app that connects hostel students with campus dining halls before cooking begins, locks attendance at meal cutoffs, displays live/final headcounts to kitchen staff (residents vs. guests switching from other halls), and tracks post-meal food waste (kg and %).

**Target scope:** Fast, demo-ready, deployed MVP covering the complete single meal cycle end-to-end.

## 2. Tech Stack & Conventions
- **Framework:** Next.js (App Router, TypeScript)
- **Styling:** Tailwind CSS (mobile-first design for student views, clean responsive dashboard for admins)
- **Icons & Charts:** `lucide-react` + `recharts`
- **Database & Auth:** Supabase (PostgreSQL + Supabase Auth + Row Level Security)
- **Validation:** `zod` on all API routes / Server Actions
- **Date/Time:** `date-fns` (all cutoff timestamps stored as UTC `timestamptz`; rendered in local campus timezone `Asia/Kolkata` via a single config constant `APP_TIMEZONE`)
- **Code rules:** Strict TypeScript, no `any`, all secrets in `.env.local` (create `.env.example`), validate every mutation on the server, run `npm run build` at the end of every milestone.

## 3. Locked MVP Business Rules (Do Not Ask — Use These Defaults)
1. **Attendance model:** **Opt-In** default (only explicit `OPT_IN` rows count toward kitchen headcount; `OPT_OUT` rows are stored to track skipped meals and avoid uncounted ambiguity).
2. **Meal slots:** `BREAKFAST`, `LUNCH`, `SNACKS`, `DINNER`.
3. **Default cutoff rules** (editable per meal by admins; configured centrally in `src/lib/config.ts`):
   - `BREAKFAST`: 22:00 the previous day
   - `LUNCH`: 09:00 same day
   - `SNACKS`: 14:30 same day
   - `DINNER`: 16:00 same day
4. **Hall switching:** Free switching between any dining halls prior to cutoff. Keep `capacity` column on `dining_halls` for future use, but do **not** enforce capacity caps in v1.
5. **Locking mechanism:** **No cron jobs.** Compute meal status dynamically everywhere (`isLocked = serverNow >= meal.cutoff_at`). Reject any RSVP insert/update on the server when locked, regardless of client UI state.
6. **Auth strategy:** Email/password login via Supabase Auth with pre-seeded demo accounts (no public student registration or roll-number verification flow in v1). Show quick demo-login helper hints on `/login` only in non-production or behind a clear `NEXT_PUBLIC_SHOW_DEMO_CREDENTIALS=true` flag.

## 4. Explicit Out-of-Scope (Do NOT Build in v1)
To keep build time minimal, skip all of the following unless explicitly requested later:
- QR code generation or entry scanning
- Email, SMS, or web push reminder notifications (use live in-app countdown banners instead)
- Weekly menu cloning / bulk CSV menu import
- Hall seating-capacity enforcement during switching
- Full `SUPER_ADMIN` user-account creation/editing or monthly CSV/PDF cost-savings exports
- Public self-service student signup

## 5. Database Schema (Supabase / PostgreSQL)
Create a single idempotent migration file at `supabase/migrations/0001_init.sql` implementing the 5 core tables plus enums and indexes:

### Enums
- `user_role`: `'STUDENT' | 'HALL_ADMIN' | 'SUPER_ADMIN'`
- `meal_type`: `'BREAKFAST' | 'LUNCH' | 'SNACKS' | 'DINNER'`
- `rsvp_status`: `'OPT_IN' | 'OPT_OUT'`

### Tables
1. **`dining_halls`**
   - `id` uuid PK default `gen_random_uuid()`
   - `name` text not null
   - `code` text unique not null (e.g., `NORTH`, `SOUTH`, `CENTRAL`)
   - `location` text
   - `capacity` integer default 300
   - `created_at` timestamptz default `now()`

2. **`users`** (linked 1:1 with `auth.users(id)` on delete cascade)
   - `id` uuid PK references `auth.users(id)`
   - `email` text unique not null
   - `full_name` text not null
   - `roll_number` text unique nullable
   - `role` user_role not null default `'STUDENT'`
   - `default_hall_id` uuid references `dining_halls(id)` nullable (required for students)
   - `managed_hall_id` uuid references `dining_halls(id)` nullable (required for `HALL_ADMIN`)
   - `created_at` timestamptz default `now()`

3. **`meals`**
   - `id` uuid PK default `gen_random_uuid()`
   - `hall_id` uuid not null references `dining_halls(id)` on delete cascade
   - `meal_date` date not null
   - `meal_type` meal_type not null
   - `main_course` text not null
   - `sides` text not null default `''`
   - `dietary_tags` text[] not null default `'{}'` (e.g., `Veg`, `Non-Veg`, `Vegan`, `Jain`)
   - `cutoff_at` timestamptz not null
   - `created_by` uuid references `users(id)`
   - `created_at` timestamptz default `now()`
   - `updated_at` timestamptz default `now()`
   - **Constraint:** `UNIQUE (hall_id, meal_date, meal_type)`

4. **`meal_rsvps`**
   - `id` uuid PK default `gen_random_uuid()`
   - `student_id` uuid not null references `users(id)` on delete cascade
   - `meal_id` uuid not null references `meals(id)` on delete cascade
   - `hall_id` uuid not null references `dining_halls(id)`
   - `meal_date` date not null
   - `meal_type` meal_type not null
   - `status` rsvp_status not null
   - `updated_at` timestamptz default `now()`
   - **CRITICAL Constraint:** `UNIQUE (student_id, meal_date, meal_type)` (guarantees a student can hold only one hall/RSVP per meal slot)

5. **`waste_logs`**
   - `id` uuid PK default `gen_random_uuid()`
   - `meal_id` uuid unique not null references `meals(id)` on delete cascade
   - `hall_id` uuid not null references `dining_halls(id)`
   - `prepared_kg` numeric(8,2) not null check (`prepared_kg >= 0`)
   - `wasted_kg` numeric(8,2) not null check (`wasted_kg >= 0 and wasted_kg <= prepared_kg`)
   - `waste_pct` numeric(5,2) generated always as (case when `prepared_kg > 0` then round((`wasted_kg` / `prepared_kg`) * 100, 2) else 0 end) stored
   - `notes` text
   - `logged_by` uuid references `users(id)`
   - `logged_at` timestamptz default `now()`

### Security & Integrity
- Enable **RLS** on all 5 tables.
  - `dining_halls` & `meals`: readable by all authenticated users; writable by `HALL_ADMIN` (only their `managed_hall_id`) and `SUPER_ADMIN`.
  - `meal_rsvps`: students can read their own rows; admins can read rows for their hall (or all halls for `SUPER_ADMIN`). All writes go through a validated PostgreSQL RPC or server-side handler.
  - `waste_logs`: readable by `HALL_ADMIN` (own hall) and `SUPER_ADMIN`; writable by `HALL_ADMIN` (own hall) and `SUPER_ADMIN`.
- Create a **PostgreSQL RPC function `upsert_meal_rsvp(p_meal_id uuid, p_status rsvp_status)`** (`SECURITY DEFINER` or checking `auth.uid()`) that atomically:
  1. Verifies caller is an authenticated `STUDENT`.
  2. Looks up the target row in `meals` (deriving `hall_id`, `meal_date`, `meal_type` directly from DB—never trusting client values).
  3. Checks `now() < meal.cutoff_at`; if expired, raises a clear error (`CUTOFF_PASSED`).
  4. Performs an idempotent `INSERT ... ON CONFLICT (student_id, meal_date, meal_type) DO UPDATE SET meal_id = EXCLUDED.meal_id, hall_id = EXCLUDED.hall_id, status = EXCLUDED.status, updated_at = now()`.
  - *Note:* Also add `CHECK` / app-level handling so double-clicking or switching halls cleanly updates the existing single row instead of duplicating.

## 6. Seed Script (`supabase/seed.sql` + `scripts/seed.ts`)
Make dates **relative to current date/time** so the app always opens with live data:
- **3 dining halls:** North Hall (`NORTH`), South Hall (`SOUTH`), Central Mess (`CENTRAL`).
- **Pre-seeded accounts** (created via Supabase Admin API in `scripts/seed.ts` using `.env.local` service role key):
  - 1 `SUPER_ADMIN` (`superadmin@campuscrave.local`)
  - 2–3 `HALL_ADMIN`s (`admin.north@...`, `admin.south@...`, `admin.central@...`)
  - 10 `STUDENT`s (`student1@campuscrave.local` … `student10@...`) distributed across default halls.
- **Meals:**
  - Past 5 days of `BREAKFAST`, `LUNCH`, `SNACKS`, `DINNER` across all halls (`cutoff_at` in the past) with realistic `waste_logs` and past `meal_rsvps`.
  - Today: at least 1 meal already locked (for demoing locked headcount + waste logging) and 2 upcoming meals with `cutoff_at` in the future (for demoing live countdowns and RSVP switching).
  - Tomorrow: all 4 meal slots open across all halls with varied main courses and dietary tags (`Veg`, `Non-Veg`, `Vegan`).

## 7. Route Map & Key Features
- **`/`** — Redirect authenticated users by role (`/student`, `/admin`, `/super-admin`), or to `/login` if signed out.
- **`/login`** — Email/password login form with error states; optional demo-account quick-fill buttons gated by `NEXT_PUBLIC_SHOW_DEMO_CREDENTIALS=true`.
- **`/student`** — Single mobile-friendly view with two tabs:
  - *Upcoming Menus (Today & Tomorrow):* Grouped by meal slot (`BREAKFAST`, `LUNCH`, `SNACKS`, `DINNER`). Each slot shows cards for all 3 halls (main course, sides, dietary tags), a live countdown timer to cutoff (amber/red banner under 1 hour), a clear badge showing current selection (`OPTED IN — North Hall`, `OPTED OUT`, or `NO RESPONSE`), and one-tap **Opt In / Switch Here** and **Opt Out** buttons. Disable buttons when locked (server remains source of truth).
  - *My History:* Compact list of past and upcoming RSVPs.
- **`/admin`** (`HALL_ADMIN` for own hall; `SUPER_ADMIN` can pass `?hallId=` selector):
  - *Headcounts & Waste:* Upcoming/today meals showing `OPEN` vs `LOCKED` badge, total `OPT_IN` headcount, split by **Regular Residents** (`student.default_hall_id === meal.hall_id`) vs. **Guest Switches** (`student.default_hall_id !== meal.hall_id`), plus `OPT_OUT` count. Clearly highlight **FINALIZED** state on locked meals.
  - *Post-Meal Waste Log:* Inline form/drawer on locked meals to enter `prepared_kg` and `wasted_kg` (shows live calculated `waste_pct`).
  - *Manage Menus:* Create/edit form for adding/updating a meal (date, slot, main course, sides, tags, cutoff time).
  - *Analytics:* 2 clean `recharts` visualizations: (1) Daily Waste % trend line/bar chart (last 7 days), (2) Top 5 dishes by waste % (or highest opt-out vs. opt-in).
- **`/super-admin`** (`SUPER_ADMIN` only):
  - Cross-hall summary KPI cards (total meals logged, average waste %, total kg prepared vs. wasted, guest-switch volume), dining hall comparison bar chart, and links to inspect each hall in `/admin?hallId=...`.

## 8. Milestones & Verification Gates
Execute strictly in sequence. Verify each gate before moving on.

- **Milestone 0 — Scaffold & Config**
  - Initialize Next.js (App Router, TypeScript, Tailwind) in the current directory if not present.
  - Install `@supabase/supabase-js`, `@supabase/ssr`, `zod`, `date-fns`, `lucide-react`, `recharts`.
  - Create `.env.example`, `src/lib/config.ts` (timezone + default cutoff hours), and Supabase client/server helpers (`src/lib/supabase/`).
  - *Gate:* `npm run build` succeeds. Pause only if `.env.local` credentials are missing before Milestone 1 database push.

- **Milestone 1 — Database Schema, RPC & Seed**
  - Write `supabase/migrations/0001_init.sql` (5 tables, enums, unique constraints, RLS, `upsert_meal_rsvp` RPC, headcount aggregation view or SQL query helper).
  - Write `scripts/seed.ts` to populate auth users, profiles, halls, relative-date meals, RSVPs, and 5 days of waste logs.
  - Generate TypeScript DB types (`src/types/database.ts`).
  - *Gate:* Schema applies cleanly with zero errors; running seed twice is idempotent or documented cleanly; confirm duplicate `(student_id, meal_date, meal_type)` insert fails at DB level.

- **Milestone 2 — Auth & Role-Based Route Protection**
  - Build `/login`, logout action, Next.js middleware (`middleware.ts`) refreshing Supabase session and guarding `/student`, `/admin`, and `/super-admin` by role.
  - Enforce role checks inside **every** API route / Server Action (never rely on middleware alone).
  - *Gate:* Student cannot access `/admin` or `/super-admin` (redirect or `403`); `HALL_ADMIN` cannot mutate another hall's meals or waste logs.

- **Milestone 3 — Admin Menu & Cutoff Management**
  - Build server actions / API endpoints (with `zod`) to create/update meals and return meals with server-computed `server_now` and `is_locked` flags.
  - Build the Manage Menus tab on `/admin`.
  - *Gate:* Creating a duplicate `(hall_id, meal_date, meal_type)` returns a clean validation error; meals display `OPEN`/`LOCKED` strictly from server clock.

- **Milestone 4 — Student Menu Browser & RSVP Engine**
  - Build `/student` mobile-first feed combining Today & Tomorrow menus, live countdown synced to `server_now` offset, one-tap Opt-In / Switch Hall / Opt-Out buttons wired to `upsert_meal_rsvp`, optimistic/disabled loading states to prevent rapid double-clicks, and *My History* tab.
  - *Gate:* Switching halls for the same meal slot updates the single existing `meal_rsvps` row (row count stays 1). Attempting to call the RSVP endpoint after `cutoff_at` returns a rejected error (`CUTOFF_PASSED`).

- **Milestone 5 — Headcounts, Waste Logging & Analytics**
  - Build headcount cards (residents vs. guests vs. opt-outs, clear `FINALIZED` badge once locked) on `/admin`.
  - Build post-meal waste logging form (`POST /api/waste-logs` or Server Action validating `wasted_kg <= prepared_kg` and `is_locked`).
  - Render the 2 `recharts` charts on `/admin` and the cross-hall overview on `/super-admin`.
  - *Gate:* Submitting an RSVP immediately updates the target hall's headcount and decrements the old hall's headcount when switching. Logging waste updates the waste % chart cleanly.

- **Milestone 6 — Edge-Case Testing, Polish & Deploy Prep**
  - Run through all edge cases:
    1. Rapid double-click on Opt-In / Switch button → single DB row, no UI flicker.
    2. Booking two halls for the same meal slot → DB unique constraint prevents duplicate row; switch updates slot cleanly.
    3. Submitting RSVP 1 second past cutoff (bypassing disabled button via `curl`/fetch) → server rejects cleanly.
    4. `STUDENT` calling admin menu/waste endpoints → `403 Forbidden`.
    5. `HALL_ADMIN` trying to edit another hall's meal → `403 Forbidden`.
  - Verify responsive layout at mobile (`390px`) and desktop (`1280px`).
  - Write concise `README.md` with setup, env vars, seed command, demo logins, and Vercel deployment steps.
  - *Gate:* `npm run lint` and `npm run build` pass with zero errors.