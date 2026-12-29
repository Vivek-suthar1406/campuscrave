import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import {
  MEAL_TYPES,
  getDefaultCutoffIso,
  getTodayDateString,
  type MealType,
  type RsvpStatus,
  type UserRole,
} from "../src/lib/config";
import type { Database } from "../src/types/database";

// Load .env.local if present (Node 20.12+/24 built-in)
const envPath = resolve(process.cwd(), ".env.local");
if (existsSync(envPath)) {
  process.loadEnvFile(envPath);
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD || "CampusCrave!2026";

if (!supabaseUrl || !serviceRoleKey) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local"
  );
  process.exit(1);
}

const supabase = createClient<Database>(supabaseUrl, serviceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

const HALLS = [
  {
    name: "North Hall",
    code: "NORTH",
    location: "North Hostel Block A",
    capacity: 320,
  },
  {
    name: "South Hall",
    code: "SOUTH",
    location: "South Hostel Complex",
    capacity: 280,
  },
  {
    name: "Central Mess",
    code: "CENTRAL",
    location: "Main Academic Plaza",
    capacity: 400,
  },
] as const;

type HallCode = (typeof HALLS)[number]["code"];

interface SeedAccount {
  email: string;
  fullName: string;
  role: UserRole;
  rollNumber: string | null;
  defaultHallCode: HallCode | null;
  managedHallCode: HallCode | null;
}

const ACCOUNTS: SeedAccount[] = [
  {
    email: "superadmin@campuscrave.local",
    fullName: "Campus Dining Director",
    role: "SUPER_ADMIN",
    rollNumber: null,
    defaultHallCode: null,
    managedHallCode: null,
  },
  {
    email: "admin.north@campuscrave.local",
    fullName: "North Hall Manager",
    role: "HALL_ADMIN",
    rollNumber: null,
    defaultHallCode: null,
    managedHallCode: "NORTH",
  },
  {
    email: "admin.south@campuscrave.local",
    fullName: "South Hall Manager",
    role: "HALL_ADMIN",
    rollNumber: null,
    defaultHallCode: null,
    managedHallCode: "SOUTH",
  },
  {
    email: "admin.central@campuscrave.local",
    fullName: "Central Mess Manager",
    role: "HALL_ADMIN",
    rollNumber: null,
    defaultHallCode: null,
    managedHallCode: "CENTRAL",
  },
  { email: "student1@campuscrave.local", fullName: "Aarav Sharma", role: "STUDENT", rollNumber: "CC2026001", defaultHallCode: "NORTH", managedHallCode: null },
  { email: "student2@campuscrave.local", fullName: "Diya Nair", role: "STUDENT", rollNumber: "CC2026002", defaultHallCode: "NORTH", managedHallCode: null },
  { email: "student3@campuscrave.local", fullName: "Rohan Verma", role: "STUDENT", rollNumber: "CC2026003", defaultHallCode: "NORTH", managedHallCode: null },
  { email: "student4@campuscrave.local", fullName: "Meera Iyer", role: "STUDENT", rollNumber: "CC2026004", defaultHallCode: "NORTH", managedHallCode: null },
  { email: "student5@campuscrave.local", fullName: "Kabir Patel", role: "STUDENT", rollNumber: "CC2026005", defaultHallCode: "SOUTH", managedHallCode: null },
  { email: "student6@campuscrave.local", fullName: "Ananya Reddy", role: "STUDENT", rollNumber: "CC2026006", defaultHallCode: "SOUTH", managedHallCode: null },
  { email: "student7@campuscrave.local", fullName: "Vikram Menon", role: "STUDENT", rollNumber: "CC2026007", defaultHallCode: "SOUTH", managedHallCode: null },
  { email: "student8@campuscrave.local", fullName: "Priya Joshi", role: "STUDENT", rollNumber: "CC2026008", defaultHallCode: "CENTRAL", managedHallCode: null },
  { email: "student9@campuscrave.local", fullName: "Siddharth Rao", role: "STUDENT", rollNumber: "CC2026009", defaultHallCode: "CENTRAL", managedHallCode: null },
  { email: "student10@campuscrave.local", fullName: "Neha Kulkarni", role: "STUDENT", rollNumber: "CC2026010", defaultHallCode: "CENTRAL", managedHallCode: null },
];

interface MenuTemplate {
  mainCourse: string;
  sides: string;
  dietaryTags: string[];
}

const MENU_POOL: Record<MealType, MenuTemplate[]> = {
  BREAKFAST: [
    { mainCourse: "Masala Dosa", sides: "Sambar, Coconut Chutney, Filter Coffee", dietaryTags: ["Veg", "Vegan"] },
    { mainCourse: "Aloo Paratha", sides: "Curd, Mango Pickle, Masala Chai", dietaryTags: ["Veg"] },
    { mainCourse: "Poha & Boiled Eggs", sides: "Sev, Lemon, Mint Chutney, Tea", dietaryTags: ["Non-Veg"] },
    { mainCourse: "Idli & Medu Vada", sides: "Sambar, Tomato Chutney, Milk", dietaryTags: ["Veg", "Jain"] },
    { mainCourse: "Upma & Sprouts Bowl", sides: "Banana, Roasted Peanuts, Green Tea", dietaryTags: ["Veg", "Vegan"] },
    { mainCourse: "Chole Bhature", sides: "Pickled Onions, Mint Chutney, Lassi", dietaryTags: ["Veg"] },
  ],
  LUNCH: [
    { mainCourse: "Paneer Butter Masala", sides: "Jeera Rice, Garlic Naan, Cucumber Raita", dietaryTags: ["Veg"] },
    { mainCourse: "Chicken Dum Biryani", sides: "Mirchi Ka Salan, Boondi Raita, Salad", dietaryTags: ["Non-Veg"] },
    { mainCourse: "Rajma Chawal", sides: "Aloo Gobhi, Phulka, Papad", dietaryTags: ["Veg", "Vegan"] },
    { mainCourse: "Dal Tadka & Kadai Veg", sides: "Steamed Rice, Chapati, Kachumber", dietaryTags: ["Veg", "Jain"] },
    { mainCourse: "Fish Curry & Rice", sides: "Cabbage Thoran, Appalam, Rasam", dietaryTags: ["Non-Veg"] },
    { mainCourse: "Chana Masala Bowl", sides: "Brown Rice, Bhindi Fry, Salad", dietaryTags: ["Veg", "Vegan"] },
  ],
  SNACKS: [
    { mainCourse: "Samosa & Chaat", sides: "Tamarind Chutney, Mint Chutney, Chai", dietaryTags: ["Veg", "Vegan"] },
    { mainCourse: "Veg Grilled Sandwich", sides: "Tomato Ketchup, Wafers, Cold Coffee", dietaryTags: ["Veg"] },
    { mainCourse: "Chicken Puff", sides: "Garlic Dip, Masala Tea", dietaryTags: ["Non-Veg"] },
    { mainCourse: "Dhokla Plate", sides: "Green Chutney, Fried Chilies, Lemon Juice", dietaryTags: ["Veg", "Jain"] },
    { mainCourse: "Corn & Sprout Bhel", sides: "Sev, Coriander, Nimbu Pani", dietaryTags: ["Veg", "Vegan"] },
    { mainCourse: "Pav Bhaji", sides: "Butter Pav, Chopped Onions, Buttermilk", dietaryTags: ["Veg"] },
  ],
  DINNER: [
    { mainCourse: "Dal Makhani & Tandoori Roti", sides: "Jeera Pulao, Mix Veg, Gulab Jamun", dietaryTags: ["Veg"] },
    { mainCourse: "Butter Chicken", sides: "Butter Naan, Steamed Rice, Green Salad", dietaryTags: ["Non-Veg"] },
    { mainCourse: "Veg Hakka Noodles & Manchurian", sides: "Hot & Sour Soup, Kimchi Salad", dietaryTags: ["Veg", "Vegan"] },
    { mainCourse: "Malai Kofta & Phulka", sides: "Peas Pulao, Dal Fry, Fruit Custard", dietaryTags: ["Veg", "Jain"] },
    { mainCourse: "Egg Curry & Parotta", sides: "Ghee Rice, Onion Salad, Payasam", dietaryTags: ["Non-Veg"] },
    { mainCourse: "Tofu Thai Green Curry", sides: "Jasmine Rice, Steamed Broccoli, Soup", dietaryTags: ["Veg", "Vegan"] },
  ],
};

function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function deterministicHash(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

async function listAllAuthUsers() {
  const byEmail = new Map<string, string>();
  let page = 1;
  const perPage = 100;

  while (true) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage });
    if (error) {
      throw new Error(`Failed to list auth users: ${error.message}`);
    }
    for (const user of data.users) {
      if (user.email) {
        byEmail.set(user.email.toLowerCase(), user.id);
      }
    }
    if (data.users.length < perPage) {
      break;
    }
    page += 1;
  }

  return byEmail;
}

async function main() {
  const now = new Date();
  const todayStr = getTodayDateString(now);
  console.log(`Seeding CampusCrave relative to ${todayStr} (Asia/Kolkata)...`);

  // 1. Upsert dining halls
  const { data: hallRows, error: hallError } = await supabase
    .from("dining_halls")
    .upsert(
      HALLS.map((h) => ({ ...h })),
      { onConflict: "code" }
    )
    .select("id, code, name");

  if (hallError || !hallRows) {
    throw new Error(`Failed to upsert dining_halls: ${hallError?.message}`);
  }

  const hallIdByCode = new Map<HallCode, string>();
  for (const row of hallRows) {
    hallIdByCode.set(row.code as HallCode, row.id);
  }
  console.log(`  ✓ ${hallRows.length} dining halls ready`);

  // 2. Ensure auth users and upsert public.users profiles
  const existingAuthUsers = await listAllAuthUsers();
  const userIdByEmail = new Map<string, string>();

  for (const account of ACCOUNTS) {
    const lowerEmail = account.email.toLowerCase();
    let userId = existingAuthUsers.get(lowerEmail);

    if (!userId) {
      const { data: created, error: createError } =
        await supabase.auth.admin.createUser({
          email: account.email,
          password: DEMO_PASSWORD,
          email_confirm: true,
          user_metadata: {
            full_name: account.fullName,
            role: account.role,
          },
        });
      if (createError || !created.user) {
        throw new Error(
          `Failed to create auth user ${account.email}: ${createError?.message}`
        );
      }
      userId = created.user.id;
    } else {
      const { error: updateError } =
        await supabase.auth.admin.updateUserById(userId, {
          password: DEMO_PASSWORD,
          email_confirm: true,
          user_metadata: {
            full_name: account.fullName,
            role: account.role,
          },
        });
      if (updateError) {
        throw new Error(
          `Failed to update auth user ${account.email}: ${updateError.message}`
        );
      }
    }

    userIdByEmail.set(lowerEmail, userId);

    const { error: profileError } = await supabase.from("users").upsert(
      {
        id: userId,
        email: account.email,
        full_name: account.fullName,
        roll_number: account.rollNumber,
        role: account.role,
        default_hall_id: account.defaultHallCode
          ? hallIdByCode.get(account.defaultHallCode) ?? null
          : null,
        managed_hall_id: account.managedHallCode
          ? hallIdByCode.get(account.managedHallCode) ?? null
          : null,
      },
      { onConflict: "id" }
    );

    if (profileError) {
      throw new Error(
        `Failed to upsert user profile ${account.email}: ${profileError.message}`
      );
    }
  }
  console.log(`  ✓ ${ACCOUNTS.length} auth users & profiles ready`);

  // 3. Upsert meals for past 5 days, today, and tomorrow (7 days x 4 slots x 3 halls = 84 meals)
  const dayOffsets = [-5, -4, -3, -2, -1, 0, 1];
  const mealPayloads: Database["public"]["Tables"]["meals"]["Insert"][] = [];

  for (const offset of dayOffsets) {
    const mealDate = addDays(todayStr, offset);

    for (let hallIdx = 0; hallIdx < HALLS.length; hallIdx++) {
      const hall = HALLS[hallIdx];
      const hallId = hallIdByCode.get(hall.code)!;
      const adminEmail = `admin.${hall.code.toLowerCase()}@campuscrave.local`;
      const createdBy = userIdByEmail.get(adminEmail) ?? null;

      for (let slotIdx = 0; slotIdx < MEAL_TYPES.length; slotIdx++) {
        const mealType = MEAL_TYPES[slotIdx];
        const pool = MENU_POOL[mealType];
        const menu = pool[(offset + 10 + hallIdx * 2 + slotIdx) % pool.length];

        let cutoffAt = getDefaultCutoffIso(mealDate, mealType);
        const cutoffMs = new Date(cutoffAt).getTime();

        // Guarantee today always has at least 1 locked meal (BREAKFAST) and
        // 2 upcoming open meals (SNACKS, DINNER) regardless of what hour seed runs.
        if (offset === 0) {
          if (mealType === "BREAKFAST" && cutoffMs >= now.getTime() - 30 * 60 * 1000) {
            cutoffAt = new Date(now.getTime() - 2 * 60 * 60 * 1000).toISOString();
          } else if (mealType === "SNACKS" && cutoffMs <= now.getTime() + 20 * 60 * 1000) {
            // Set SNACKS urgent (~42 min from now) to showcase amber/red countdown
            cutoffAt = new Date(now.getTime() + 42 * 60 * 1000).toISOString();
          } else if (mealType === "DINNER" && cutoffMs <= now.getTime() + 2 * 60 * 60 * 1000) {
            cutoffAt = new Date(now.getTime() + 3 * 60 * 60 * 1000).toISOString();
          }
        } else if (offset === 1 && cutoffMs <= now.getTime() + 60 * 60 * 1000) {
          cutoffAt = new Date(now.getTime() + (8 + slotIdx * 3) * 60 * 60 * 1000).toISOString();
        }

        mealPayloads.push({
          hall_id: hallId,
          meal_date: mealDate,
          meal_type: mealType,
          main_course: menu.mainCourse,
          sides: menu.sides,
          dietary_tags: menu.dietaryTags,
          cutoff_at: cutoffAt,
          created_by: createdBy,
        });
      }
    }
  }

  const { data: mealRows, error: mealError } = await supabase
    .from("meals")
    .upsert(mealPayloads, { onConflict: "hall_id,meal_date,meal_type" })
    .select("id, hall_id, meal_date, meal_type, cutoff_at");

  if (mealError || !mealRows) {
    throw new Error(`Failed to upsert meals: ${mealError?.message}`);
  }
  console.log(`  ✓ ${mealRows.length} meals ready`);

  // Index meals by (hallCode, mealDate, mealType)
  const hallCodeById = new Map<string, HallCode>();
  for (const [code, id] of hallIdByCode.entries()) {
    hallCodeById.set(id, code);
  }

  const mealByKey = new Map<string, (typeof mealRows)[number]>();
  for (const m of mealRows) {
    const code = hallCodeById.get(m.hall_id)!;
    mealByKey.set(`${code}|${m.meal_date}|${m.meal_type}`, m);
  }

  // 4. Upsert realistic RSVPs across past 5 days, today, and tomorrow
  const students = ACCOUNTS.filter((a) => a.role === "STUDENT");
  const rsvpPayloads: Database["public"]["Tables"]["meal_rsvps"]["Insert"][] = [];

  for (const offset of dayOffsets) {
    const mealDate = addDays(todayStr, offset);

    for (const mealType of MEAL_TYPES) {
      for (const student of students) {
        const studentId = userIdByEmail.get(student.email.toLowerCase())!;
        const homeHall = student.defaultHallCode!;
        const h = deterministicHash(`${student.email}|${mealDate}|${mealType}`);

        // Leave some upcoming slots unresponded so students can test fresh opt-in
        if (offset >= 0) {
          const sampleMeal = mealByKey.get(`${homeHall}|${mealDate}|${mealType}`);
          const isLocked = sampleMeal
            ? new Date(sampleMeal.cutoff_at).getTime() <= now.getTime()
            : false;

          if (!isLocked && h % 5 === 0) {
            continue;
          }
        }

        // 15% opt-out, 22% guest switch, 63% resident opt-in
        let status: RsvpStatus = "OPT_IN";
        let targetHall: HallCode = homeHall;

        if (h % 20 < 3) {
          status = "OPT_OUT";
        } else if (h % 20 >= 15) {
          const otherHalls = HALLS.map((x) => x.code).filter((c) => c !== homeHall);
          targetHall = otherHalls[h % otherHalls.length];
        }

        const targetMeal = mealByKey.get(`${targetHall}|${mealDate}|${mealType}`);
        if (!targetMeal) continue;

        rsvpPayloads.push({
          student_id: studentId,
          meal_id: targetMeal.id,
          hall_id: targetMeal.hall_id,
          meal_date: mealDate,
          meal_type: mealType,
          status,
        });
      }
    }
  }

  const { error: rsvpError } = await supabase
    .from("meal_rsvps")
    .upsert(rsvpPayloads, { onConflict: "student_id,meal_date,meal_type" });

  if (rsvpError) {
    throw new Error(`Failed to upsert meal_rsvps: ${rsvpError.message}`);
  }
  console.log(`  ✓ ${rsvpPayloads.length} RSVPs ready`);

  // 5. Upsert realistic waste logs for the past 5 days (leaving today's locked meal ready for live demo)
  const wastePayloads: Database["public"]["Tables"]["waste_logs"]["Insert"][] = [];
  const wasteNotes = [
    "Slightly lower dinner turnout due to lab schedule.",
    "Popular main course — minimal leftovers.",
    "Extra rice remained at closing.",
    "Good alignment with final RSVP headcount.",
    "Higher plate waste on side salad.",
    null,
  ];

  for (const meal of mealRows) {
    if (meal.meal_date >= todayStr) continue;

    const hallCode = hallCodeById.get(meal.hall_id)!;
    const h = deterministicHash(`waste|${hallCode}|${meal.meal_date}|${meal.meal_type}`);
    const basePrepared =
      meal.meal_type === "SNACKS"
        ? 22 + (h % 18)
        : meal.meal_type === "BREAKFAST"
          ? 38 + (h % 24)
          : 55 + (h % 35);
    const wasteRatio = 0.04 + ((h % 15) / 100); // 4% - 18%
    const preparedKg = Number(basePrepared.toFixed(2));
    const wastedKg = Number(Math.min(preparedKg, preparedKg * wasteRatio).toFixed(2));
    const adminEmail = `admin.${hallCode.toLowerCase()}@campuscrave.local`;

    wastePayloads.push({
      meal_id: meal.id,
      hall_id: meal.hall_id,
      prepared_kg: preparedKg,
      wasted_kg: wastedKg,
      notes: wasteNotes[h % wasteNotes.length],
      logged_by: userIdByEmail.get(adminEmail) ?? null,
    });
  }

  const { error: wasteError } = await supabase
    .from("waste_logs")
    .upsert(wastePayloads, { onConflict: "meal_id" });

  if (wasteError) {
    throw new Error(`Failed to upsert waste_logs: ${wasteError.message}`);
  }
  console.log(`  ✓ ${wastePayloads.length} waste logs ready`);

  console.log("\nSeed complete! Demo password:", DEMO_PASSWORD);
  console.log("  SUPER_ADMIN : superadmin@campuscrave.local");
  console.log("  HALL_ADMIN  : admin.north@campuscrave.local | admin.south@campuscrave.local | admin.central@campuscrave.local");
  console.log("  STUDENT     : student1@campuscrave.local ... student10@campuscrave.local");
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exitCode = 1;
});
