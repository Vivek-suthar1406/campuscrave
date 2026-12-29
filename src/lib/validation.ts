import { z } from "zod";
import {
  MEAL_TYPES,
  RSVP_STATUSES,
  parseZonedDateTimeLocalToUtcIso,
} from "@/lib/config";

export const dateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format.");

export const uuidSchema = z.string().uuid("Invalid identifier format.");

export const mealTypeSchema = z.enum(MEAL_TYPES);

const dietaryTagsSchema = z
  .array(z.string().trim().min(1).max(32))
  .max(8)
  .transform((tags) => Array.from(new Set(tags)));

const cutoffLocalSchema = z
  .string()
  .trim()
  .regex(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/,
    "Cutoff must be in YYYY-MM-DDTHH:mm format."
  );

const cutoffAtIsoSchema = z
  .string()
  .trim()
  .refine(
    (val) => !Number.isNaN(Date.parse(val)) && /(?:Z|[+-]\d{2}:\d{2})$/.test(val),
    "cutoff_at must be a valid ISO-8601 timestamp with timezone offset."
  );

export const createMealSchema = z
  .object({
    hall_id: uuidSchema,
    meal_date: dateStringSchema,
    meal_type: mealTypeSchema,
    main_course: z
      .string()
      .trim()
      .min(2, "Main course must be at least 2 characters.")
      .max(120, "Main course must be under 120 characters."),
    sides: z
      .string()
      .trim()
      .max(300, "Sides must be under 300 characters.")
      .default(""),
    dietary_tags: dietaryTagsSchema.default([]),
    cutoff_local: cutoffLocalSchema.optional(),
    cutoff_at: cutoffAtIsoSchema.optional(),
  })
  .refine((data) => Boolean(data.cutoff_local || data.cutoff_at), {
    message: "Provide a cutoff date and time.",
    path: ["cutoff_local"],
  });

export const updateMealSchema = z
  .object({
    main_course: z
      .string()
      .trim()
      .min(2, "Main course must be at least 2 characters.")
      .max(120, "Main course must be under 120 characters.")
      .optional(),
    sides: z
      .string()
      .trim()
      .max(300, "Sides must be under 300 characters.")
      .optional(),
    dietary_tags: dietaryTagsSchema.optional(),
    cutoff_local: cutoffLocalSchema.optional(),
    cutoff_at: cutoffAtIsoSchema.optional(),
  })
  .refine(
    (data) =>
      data.main_course !== undefined ||
      data.sides !== undefined ||
      data.dietary_tags !== undefined ||
      data.cutoff_local !== undefined ||
      data.cutoff_at !== undefined,
    { message: "Provide at least one field to update." }
  );

export const rsvpStatusSchema = z.enum(RSVP_STATUSES);

export const upsertRsvpSchema = z.object({
  meal_id: uuidSchema,
  status: rsvpStatusSchema,
});

export const upsertWasteLogSchema = z
  .object({
    meal_id: uuidSchema,
    prepared_kg: z
      .number()
      .finite("Prepared weight must be a valid number.")
      .min(0, "Prepared weight cannot be negative.")
      .max(50000, "Prepared weight is unrealistically high."),
    wasted_kg: z
      .number()
      .finite("Wasted weight must be a valid number.")
      .min(0, "Wasted weight cannot be negative.")
      .max(50000, "Wasted weight is unrealistically high."),
    notes: z
      .string()
      .trim()
      .max(500, "Notes must be under 500 characters.")
      .optional()
      .nullable(),
  })
  .refine((data) => data.wasted_kg <= data.prepared_kg, {
    message: "Wasted weight cannot exceed prepared weight.",
    path: ["wasted_kg"],
  });

/**
 * Resolves cutoff input to a UTC ISO string using APP_TIMEZONE for local values.
 */
export function resolveCutoffUtcIso(input: {
  cutoff_local?: string;
  cutoff_at?: string;
}): string | null {
  if (input.cutoff_local) {
    return parseZonedDateTimeLocalToUtcIso(input.cutoff_local);
  }
  if (input.cutoff_at) {
    const ms = Date.parse(input.cutoff_at);
    return Number.isNaN(ms) ? null : new Date(ms).toISOString();
  }
  return null;
}
