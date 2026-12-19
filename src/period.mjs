// Periods of a recap: a day, a week, a month or a year. Plain date math on `YYYY-MM-DD` strings.

const DAY = 86_400_000;

export const PERIODS = ["day", "week", "month", "year"];

/** `YYYY-MM-DD` of an ISO time in `tz`. */
export const localDate = (iso, tz) =>
   new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
   }).format(new Date(iso));

/** Date and hour (0–23) of an ISO time in `tz`. */
export const localParts = (iso, tz) => {
   const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-CA", {
         timeZone: tz,
         year: "numeric",
         month: "2-digit",
         day: "2-digit",
         hour: "2-digit",
         hourCycle: "h23",
      })
         .formatToParts(new Date(iso))
         .map((p) => [p.type, p.value]),
   );
   return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) % 24 };
};

export const addDays = (date, n) =>
   new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

/** Monday = 0 … Sunday = 6. */
export const weekdayOf = (date) => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;

const firstOfNextMonth = (date) => {
   const [y, m] = date.split("-").map(Number);
   return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
};

// biome-ignore lint/complexity/useMathMinMax: ISO date strings, not numbers
const minDate = (a, b) => (a < b ? a : b);

const daysOf = (start, end) => {
   if (end < start) throw new Error(`Bad range: ${start} > ${end}`);
   const days = [];
   for (let day = start; day <= end; day = addDays(day, 1)) days.push(day);
   return days;
};

/**
 * Week range. Without `from` — Monday of the week of `today`. Without `to` — Sunday or today,
 * whichever comes first, so an unfinished week shows no future days.
 */
export const weekRange = ({ today, from, to }) => {
   const start = from ?? addDays(today, -weekdayOf(today));
   const end = to ?? minDate(addDays(start, 6), today);
   return { from: start, to: end, days: daysOf(start, end) };
};

/**
 * Range of a period. `day` — `from` or today. `week` — `weekRange`. `month` and `year` start on the
 * first day of the month or year of `from` (or today) and end on its last day or today, whichever
 * comes first. `to` always wins.
 */
export const periodRange = ({ period = "week", today, from, to }) => {
   if (!PERIODS.includes(period))
      throw new Error(`Unknown period "${period}": use ${PERIODS.join(", ")}`);
   if (period === "week") return { period, ...weekRange({ today, from, to }) };
   const base = from ?? today;
   let start = base;
   let last = base;
   if (period === "month") {
      start = `${base.slice(0, 7)}-01`;
      last = addDays(firstOfNextMonth(start), -1);
   } else if (period === "year") {
      start = `${base.slice(0, 4)}-01-01`;
      last = `${base.slice(0, 4)}-12-31`;
   }
   const end = to ?? minDate(last, today);
   return { period, from: start, to: end, days: daysOf(start, end) };
};

/** Output folder name: a week keeps its Monday, other periods get a prefix. */
export const periodSlug = ({ period = "week", from }) => {
   if (period === "day") return `day-${from}`;
   if (period === "month") return `month-${from.slice(0, 7)}`;
   if (period === "year") return `year-${from.slice(0, 4)}`;
   return from;
};

/** Chart buckets: hours of a day, days of a week or month, months of a year. */
export const bucketKeys = (period, days) => {
   if (period === "day") return Array.from({ length: 24 }, (_, h) => String(h).padStart(2, "0"));
   if (period === "year") return [...new Set(days.map((d) => d.slice(0, 7)))];
   return days;
};

/** Bucket key of a `localParts` moment. */
export const bucketOf = (period, { date, hour }) => {
   if (period === "day") return String(hour).padStart(2, "0");
   if (period === "year") return date.slice(0, 7);
   return date;
};

/** Timeline rows: weeks (Monday start, cut by the range) of a month, months of a year. */
export const timelineRanges = (period, days) => {
   if (period !== "month" && period !== "year") return [];
   const rows = new Map();
   for (const day of days) {
      const key = period === "year" ? day.slice(0, 7) : addDays(day, -weekdayOf(day));
      const row = rows.get(key) ?? { key, from: day, to: day };
      row.to = day;
      rows.set(key, row);
   }
   return [...rows.values()];
};

/**
 * Search windows for `gh … --search`: GitHub returns at most 1000 results per query, so a range
 * longer than one calendar month is asked month by month. Each window is one day wider on both
 * sides (GitHub works in UTC); results are filtered by local day and deduplicated by the caller.
 */
export const searchWindows = (from, to) => {
   const windows = [];
   for (let start = from; start <= to; ) {
      const end = minDate(addDays(firstOfNextMonth(start), -1), to);
      windows.push(`${addDays(start, -1)}..${addDays(end, 1)}`);
      start = addDays(end, 1);
   }
   return windows;
};
