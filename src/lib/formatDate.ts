// Single IST date formatting utility used across Solvenation.
// Always store ISO strings internally and format only at display time.

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const IST_TIMEZONE = "Asia/Kolkata";

function getOrdinal(day: number): string {
  if (day >= 11 && day <= 13) return `${day}th`;
  switch (day % 10) {
    case 1:
      return `${day}st`;
    case 2:
      return `${day}nd`;
    case 3:
      return `${day}rd`;
    default:
      return `${day}th`;
  }
}

function parseIsoToDate(input: string | Date): Date | null {
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : input;
  }
  const trimmed = String(input ?? "").trim();
  if (!trimmed) return null;

  // Date-only ISO string (YYYY-MM-DD): interpret in IST midnight so the day never shifts
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const parsed = new Date(`${trimmed}T00:00:00+05:30`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  // Space-separated SQLite timestamp (YYYY-MM-DD HH:MM:SS) — treat as UTC
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(trimmed)
    ? `${trimmed.replace(" ", "T")}Z`
    : trimmed;

  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function getIstParts(date: Date) {
  const formatter = new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TIMEZONE,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });

  const parts = formatter.formatToParts(date);
  const map: Record<string, string> = {};
  for (const part of parts) {
    map[part.type] = part.value;
  }

  const day = Number(map.day);
  const monthIndex = Number(map.month) - 1;
  const year = map.year;
  const hour = map.hour;
  const minute = map.minute;
  const dayPeriod = (map.dayPeriod ?? "").toUpperCase();

  return { day, monthIndex, year, hour, minute, dayPeriod };
}

/**
 * Formats an ISO date or timestamp in IST as "12th Dec, 2026".
 */
export function formatDate(input?: string | Date | null): string {
  if (!input) return "";
  const date = parseIsoToDate(input);
  if (!date) return typeof input === "string" ? input : "";

  const { day, monthIndex, year } = getIstParts(date);
  const monthName = MONTHS[monthIndex] ?? "";
  return `${getOrdinal(day)} ${monthName}, ${year}`;
}

/**
 * Formats an ISO timestamp in IST as "12th Dec, 2026, 6:30 PM".
 */
export function formatDateTime(input?: string | Date | null): string {
  if (!input) return "";
  const date = parseIsoToDate(input);
  if (!date) return typeof input === "string" ? input : "";

  const { day, monthIndex, year, hour, minute, dayPeriod } = getIstParts(date);
  const monthName = MONTHS[monthIndex] ?? "";
  return `${getOrdinal(day)} ${monthName}, ${year}, ${hour}:${minute} ${dayPeriod}`;
}
