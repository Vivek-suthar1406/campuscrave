-- CampusCrave — Base Seed (Dining Halls)
-- Auth users, profiles, relative-date meals, RSVPs, and waste logs are seeded via `scripts/seed.ts`.
-- Safe to run multiple times (idempotent).

insert into public.dining_halls (name, code, location, capacity)
values
  ('North Hall', 'NORTH', 'North Hostel Block A', 320),
  ('South Hall', 'SOUTH', 'South Hostel Complex', 280),
  ('Central Mess', 'CENTRAL', 'Main Academic Plaza', 400)
on conflict (code) do update
set
  name = excluded.name,
  location = excluded.location,
  capacity = excluded.capacity;
