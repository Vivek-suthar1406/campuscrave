export const APP_TIMEZONE = "Asia/Kolkata" as const;

export const MEAL_TYPES = ["BREAKFAST", "LUNCH", "SNACKS", "DINNER"] as const;
export type MealType = (typeof MEAL_TYPES)[number];

export const MEAL_LABELS: Record<MealType, string> = {
  BREAKFAST: "Breakfast",
  LUNCH: "Lunch",
  SNACKS: "Snacks",
  DINNER: "Dinner",
};

export const USER_ROLES = ["STUDENT", "HALL_ADMIN", "SUPER_ADMIN"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const RSVP_STATUSES = ["OPT_IN", "OPT_OUT"] as const;
export type RsvpStatus = (typeof RSVP_STATUSES)[number];

export const DIETARY_TAG_OPTIONS = ["Veg", "Non-Veg", "Vegan", "Jain"] as const;

export interface CutoffRule {
  /** Offset in days relative to meal_date (-1 = previous day, 0 = same day). */
  dayOffset: number;
  /** Hour in 24h format in APP_TIMEZONE. */
  hour: number;
  /** Minute in APP_TIMEZONE. */
  minute: number;
}

export const DEFAULT_CUTOFF_RULES: Record<MealType, CutoffRule> = {
  BREAKFAST: { dayOffset: -1, hour: 22, minute: 0 },
  LUNCH: { dayOffset: 0, hour: 9, minute: 0 },
  SNACKS: { dayOffset: 0, hour: 14, minute: 30 },
  DINNER: { dayOffset: 0, hour: 16, minute: 0 },
};

/** Threshold (ms) below which countdown banners highlight as urgent. */
export const URGENT_CUTOFF_MS = 60 * 60 * 1000;

export const SHOW_DEMO_CREDENTIALS =
  process.env.NEXT_PUBLIC_SHOW_DEMO_CREDENTIALS === "true";

function getTimeZoneOffsetMinutes(utcMs: number, timeZone: string): number {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  const parts = formatter.formatToParts(new Date(utcMs));
  const lookup = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);

  const asUtc = Date.UTC(
    lookup("year"),
    lookup("month") - 1,
    lookup("day"),
    lookup("hour"),
    lookup("minute"),
    lookup("second")
  );

  return Math.round((asUtc - utcMs) / 60000);
}

/**
 * Converts a local wall-clock date/time in APP_TIMEZONE to a UTC ISO string.
 * `dateStr` must be `YYYY-MM-DD`.
 */
export function zonedDateTimeToUtcIso(
  dateStr: string,
  hour: number,
  minute: number,
  timeZone: string = APP_TIMEZONE
): string {
  const [year, month, day] = dateStr.split("-").map(Number);
  const naiveUtcMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const initialOffsetMin = getTimeZoneOffsetMinutes(naiveUtcMs, timeZone);
  const candidateUtcMs = naiveUtcMs - initialOffsetMin * 60000;
  const refinedOffsetMin = getTimeZoneOffsetMinutes(candidateUtcMs, timeZone);
  return new Date(naiveUtcMs - refinedOffsetMin * 60000).toISOString();
}

/**
 * Returns the default cutoff timestamp (UTC ISO string) for a given meal date and type.
 */
export function getDefaultCutoffIso(mealDate: string, mealType: MealType): string {
  const rule = DEFAULT_CUTOFF_RULES[mealType];
  const [year, month, day] = mealDate.split("-").map(Number);
  const target = new Date(Date.UTC(year, month - 1, day + rule.dayOffset));
  const targetDateStr = target.toISOString().slice(0, 10);
  return zonedDateTimeToUtcIso(targetDateStr, rule.hour, rule.minute, APP_TIMEZONE);
}

/**
 * Returns today's calendar date string (YYYY-MM-DD) in APP_TIMEZONE.
 */
export function getTodayDateString(
  referenceDate: Date = new Date(),
  timeZone: string = APP_TIMEZONE
): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(referenceDate);
}

/**
 * Adds whole calendar days to a YYYY-MM-DD date string without timezone drift.
 */
export function addCalendarDays(dateStr: string, days: number): string {
  const [year, month, day] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(year, month - 1, day + days));
  return dt.toISOString().slice(0, 10);
}

/**
 * Converts a UTC ISO timestamp to `YYYY-MM-DDTHH:mm` in APP_TIMEZONE
 * for reliable binding to `<input type="datetime-local">`.
 */
export function utcIsoToZonedDateTimeLocal(
  utcIso: string,
  timeZone: string = APP_TIMEZONE
): string {
  const date = new Date(utcIso);
  if (Number.isNaN(date.getTime())) return "";

  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

  const parts = formatter.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "00";

  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

/**
 * Parses a local datetime string (`YYYY-MM-DDTHH:mm` or `YYYY-MM-DDTHH:mm:ss`)
 * interpreted explicitly in APP_TIMEZONE into a UTC ISO string.
 */
export function parseZonedDateTimeLocalToUtcIso(
  localValue: string,
  timeZone: string = APP_TIMEZONE
): string | null {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(
    localValue.trim()
  );
  if (!match) return null;

  const [, dateStr, hourStr, minStr] = match;
  const hour = Number(hourStr);
  const minute = Number(minStr);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;

  const iso = zonedDateTimeToUtcIso(dateStr, hour, minute, timeZone);
  return Number.isNaN(Date.parse(iso)) ? null : iso;
}

/**
 * Returns the default cutoff as `YYYY-MM-DDTHH:mm` in APP_TIMEZONE for form prefill.
 */
export function getDefaultCutoffLocalInput(
  mealDate: string,
  mealType: MealType
): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(mealDate)) return "";
  return utcIsoToZonedDateTimeLocal(
    getDefaultCutoffIso(mealDate, mealType),
    APP_TIMEZONE
  );
}

/**
 * Formats a UTC ISO timestamp for human display in APP_TIMEZONE.
 */
export function formatZonedDateTime(
  utcIso: string,
  timeZone: string = APP_TIMEZONE
): string {
  const date = new Date(utcIso);
  if (Number.isNaN(date.getTime())) return utcIso;

  return new Intl.DateTimeFormat("en-IN", {
    timeZone,
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

/**
 * Formats a YYYY-MM-DD meal date cleanly without shifting across timezones.
 */
export function formatMealDateLabel(dateStr: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return dateStr;
  const [, y, m, d] = match;
  const utcDate = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "UTC",
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(utcDate);
}

/**
 * Computes meal lock status strictly from a server-provided timestamp.
 */
export function isMealLockedAt(cutoffAtIso: string, serverNowIso: string): boolean {
  return Date.parse(serverNowIso) >= Date.parse(cutoffAtIso);
}
