// Health numbers of a period: PR speed and size, when the team works, streaks. Pure functions.

import { weekdayOf } from "./period.mjs";

export const median = (values) => {
   if (!values.length) return null;
   const sorted = [...values].sort((a, b) => a - b);
   const mid = Math.floor(sorted.length / 2);
   return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

/** Nearest-rank percentile. */
export const percentile = (values, p) => {
   if (!values.length) return null;
   const sorted = [...values].sort((a, b) => a - b);
   return sorted[
      Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))
   ];
};

/**
 * PR speed: hours from opened to merged (median, p90, slowest), PRs merged without a review from
 * someone other than the author, reviews per PR. `prs` need `createdAt`, `mergedAt`, `reviewers`
 * (people other than the author) and `reviews` (count).
 */
export const prSpeed = (prs) => {
   const timed = prs
      .filter((pr) => pr.createdAt && pr.mergedAt)
      .map((pr) => ({
         pr,
         hours: Math.max(0, (Date.parse(pr.mergedAt) - Date.parse(pr.createdAt)) / 3_600_000),
      }));
   if (!timed.length) return null;
   const hours = timed.map((t) => t.hours);
   const slowest = timed.reduce((a, b) => (b.hours > a.hours ? b : a));
   return {
      count: timed.length,
      medianHours: median(hours),
      p90Hours: percentile(hours, 90),
      slowest: { number: slowest.pr.number, title: slowest.pr.title, hours: slowest.hours },
      noReview: prs.filter((pr) => !pr.reviewers).length,
      reviewsPerPr: prs.reduce((s, pr) => s + (pr.reviews ?? 0), 0) / prs.length,
   };
};

export const SIZE_LIMITS = { S: 50, M: 300, L: 1000 };

export const sizeOf = (lines) =>
   lines < SIZE_LIMITS.S ? "S" : lines < SIZE_LIMITS.M ? "M" : lines < SIZE_LIMITS.L ? "L" : "XL";

/** PR count by changed lines (`pr.lines`): S < 50, M < 300, L < 1000, XL; and the biggest PR. */
export const prSizes = (prs) => {
   const sizes = { S: 0, M: 0, L: 0, XL: 0 };
   let biggest = null;
   for (const pr of prs) {
      const lines = pr.lines ?? 0;
      sizes[sizeOf(lines)] += 1;
      if (!biggest || lines > biggest.lines)
         biggest = { number: pr.number, title: pr.title, lines };
   }
   return { ...sizes, biggest };
};

/** Commits per weekday × hour (Monday first), and the weekend and night (22:00–06:00) counts. */
export const activityGrid = (moments) => {
   const grid = Array.from({ length: 7 }, () => Array(24).fill(0));
   let weekend = 0;
   let night = 0;
   for (const { date, hour } of moments) {
      const weekday = weekdayOf(date);
      grid[weekday][hour] += 1;
      if (weekday >= 5) weekend += 1;
      if (hour >= 22 || hour < 6) night += 1;
   }
   return { grid, weekend, night, total: moments.length };
};

/** The longest run of days with at least one commit. */
export const longestStreak = (days, counts) => {
   let best = { days: 0, from: null, to: null };
   let run = 0;
   let start = null;
   for (const day of days) {
      if (counts[day] > 0) {
         run += 1;
         start ??= day;
         if (run > best.days) best = { days: run, from: start, to: day };
      } else {
         run = 0;
         start = null;
      }
   }
   return best;
};

/** The day with the most commits; `null` when no day has one. */
export const busiestDay = (days, counts) => {
   let best = null;
   for (const day of days)
      if (counts[day] > 0 && (!best || counts[day] > best.commits))
         best = { date: day, commits: counts[day] };
   return best;
};
