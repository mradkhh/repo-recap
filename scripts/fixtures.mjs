// Builds the fake demo data: adds the period fields to `examples/fixture.json` (a week) and writes
// `examples/fixture-year.json` (a year) from it. Deterministic: run it again, get the same files.
// node scripts/fixtures.mjs

import { readFileSync, writeFileSync } from "node:fs";
import { addDays, weekdayOf } from "../src/period.mjs";

const file = (name) => new URL(`../examples/${name}`, import.meta.url);
const write = (name, data) => writeFileSync(file(name), `${JSON.stringify(data, null, 3)}\n`);
// Fixed pseudo-random numbers in [0, 1)
const noise = (i) => {
   const x = Math.sin(i * 12.9898) * 43758.5453;
   return x - Math.floor(x);
};

/** Spreads the commits of each day over working hours, a few late in the evening. */
const grid = (days) => {
   const out = Array.from({ length: 7 }, () => Array(24).fill(0));
   let seed = 1;
   for (const { date, commits } of days)
      for (let c = 0; c < commits; c += 1) {
         const r = noise(seed++);
         const hour =
            r < 0.08 ? 22 + Math.floor(noise(seed++) * 2) : 9 + Math.floor(noise(seed++) * 10);
         out[weekdayOf(date)][hour % 24] += 1;
      }
   return out;
};

const activity = (days) => {
   const g = grid(days);
   const total = g.flat().reduce((s, n) => s + n, 0);
   const night = g.reduce(
      (s, row) =>
         s + row.slice(22).reduce((a, b) => a + b, 0) + row.slice(0, 6).reduce((a, b) => a + b, 0),
      0,
   );
   const weekend = [...g[5], ...g[6]].reduce((s, n) => s + n, 0);
   return { grid: g, weekend, night, total };
};

// --- Week
const week = JSON.parse(readFileSync(file("fixture.json"), "utf8"));
week.period = "week";
week.buckets = week.days.map((d) => ({ key: d.date, commits: d.commits }));
week.health = {
   speed: {
      count: 31,
      medianHours: 19.5,
      p90Hours: 71,
      slowest: { number: 2384, title: "Checkout: one-page flow", hours: 142 },
      noReview: 4,
      reviewsPerPr: 1.6,
   },
   sizes: {
      S: 9,
      M: 13,
      L: 6,
      XL: 3,
      biggest: { number: 2371, title: "Inventory sync with the warehouse API", lines: 2840 },
   },
   activity: activity(week.days),
   busiest: { date: "2026-12-17", commits: 24 },
   streak: { days: 7, from: "2026-12-14", to: "2026-12-20" },
   newContributors: ["Sam Okafor"],
   backlog: { start: 61, end: 65 },
   stalePrs: 2,
   quality: {
      fixCommits: 24,
      reverts: 1,
      testFiles: 38,
      codeFiles: 374,
      topAuthor: { name: "Mira Chen", commits: 44 },
      humanCommits: 96,
      prsWithoutIssue: 5,
   },
};
week.timeline = [];
// Work not on main yet, as of the last day of the week
week.inFlight = {
   at: "2026-12-20T17:30:00Z",
   branch: "main",
   stages: [
      { name: "main", last: { at: "2026-12-20T15:12:00Z", kind: "pr_merge" } },
      { name: "staging", last: { at: "2026-12-17T10:40:00Z", kind: "push" } },
      { name: "production", last: { at: "2026-12-17T16:05:00Z", kind: "pr_merge" } },
   ],
   gaps: [
      {
         from: "main",
         to: "staging",
         equal: false,
         items: [
            { number: 2391, title: "Cart: save for later", at: "2026-12-20T15:12:00Z" },
            {
               number: 2388,
               title: "Search: typo-tolerant product search",
               at: "2026-12-19T11:02:00Z",
            },
            { number: 2385, title: "Admin: bulk price editor", at: "2026-12-18T09:30:00Z" },
            {
               number: 2380,
               title: "fix(web): price rounding on mobile",
               at: "2026-12-17T14:20:00Z",
            },
         ],
         oldest: "2026-12-17T14:20:00Z",
      },
      { from: "staging", to: "production", equal: true, items: [], oldest: null },
   ],
   prs: [
      {
         number: 2402,
         title: "Checkout: Apple Pay and Google Pay",
         owner: "mira",
         draft: false,
         createdAt: "2026-12-16T08:00:00Z",
         ageDays: 4,
         added: 2140,
         deleted: 380,
         commitsInRange: 14,
         lastCommitAt: "2026-12-20T16:40:00Z",
      },
      {
         number: 2398,
         title: "Inventory: multi-warehouse stock",
         owner: "leopark",
         draft: true,
         createdAt: "2026-12-12T10:00:00Z",
         ageDays: 8,
         added: 5320,
         deleted: 1210,
         commitsInRange: 9,
         lastCommitAt: "2026-12-19T18:10:00Z",
      },
      {
         number: 2405,
         title: "Design system: date picker",
         owner: "sam-o",
         draft: false,
         createdAt: "2026-12-19T09:00:00Z",
         ageDays: 1,
         added: 640,
         deleted: 45,
         commitsInRange: 5,
         lastCommitAt: "2026-12-20T12:00:00Z",
      },
      {
         number: 2390,
         title: "Orders: partial refunds",
         owner: "leopark",
         draft: false,
         createdAt: "2026-12-15T13:00:00Z",
         ageDays: 5,
         added: 310,
         deleted: 90,
         commitsInRange: 2,
         lastCommitAt: "2026-12-18T15:00:00Z",
      },
      {
         number: 2311,
         title: "Search: rewrite the indexer",
         owner: "mira",
         draft: true,
         createdAt: "2026-11-28T09:00:00Z",
         ageDays: 22,
         added: 7800,
         deleted: 2900,
         commitsInRange: 0,
         lastCommitAt: "2026-12-02T10:00:00Z",
      },
   ],
   branches: [
      {
         branch: "spike/edge-cache",
         owner: "leopark",
         added: 420,
         deleted: 12,
         lastCommitAt: "2026-12-19T20:00:00Z",
         commitsInRange: 3,
      },
   ],
   authors: [
      { login: "mira", name: "Mira Chen", commits: 14, added: 9940, deleted: 3280, prs: 2 },
      { login: "leopark", name: "Leo Park", commits: 14, added: 6050, deleted: 1312, prs: 2 },
      { login: "sam-o", name: "Sam Okafor", commits: 5, added: 640, deleted: 45, prs: 1 },
   ],
   commits: 33,
};
write("fixture.json", week);

// --- Year: the same team over 2026, scaled up
const year = structuredClone(week);
year.period = "year";
year.from = "2026-01-01";
year.to = "2026-12-20";
year.days = [];
for (let day = year.from, i = 0; day <= year.to; day = addDays(day, 1), i += 1) {
   const weekend = weekdayOf(day) >= 5;
   const month = Number(day.slice(5, 7));
   // A quiet August, a busy autumn
   const season = month === 8 ? 0.4 : month >= 9 ? 1.3 : 1;
   const base = weekend ? 0.4 : 14;
   year.days.push({ date: day, commits: Math.round(base * season * (0.5 + noise(i + 7))) });
}
const commits = year.days.reduce((s, d) => s + d.commits, 0);
const scale = commits / week.totals.commits;
for (const key of Object.keys(year.totals)) year.totals[key] = Math.round(week.totals[key] * scale);
year.totals.commits = commits;
for (const a of year.authors)
   for (const key of ["prs", "commits", "aiCommits", "added", "deleted", "issuesOpened"])
      a[key] = Math.round(a[key] * scale);
for (const a of year.areas) {
   a.added = Math.round(a.added * scale);
   a.deleted = Math.round(a.deleted * scale);
}
for (const key of Object.keys(year.commitTypes))
   year.commitTypes[key] = Math.round(year.commitTypes[key] * scale);
for (const l of year.closedLabels) l.count = Math.round(l.count * scale);
for (const c of year.chips) c.count = Math.round(c.count * scale);
year.chips = year.chips.map((c) => ({ ...c, span: "" }));
const months = [...new Set(year.days.map((d) => d.date.slice(0, 7)))];
year.buckets = months.map((key) => ({
   key,
   commits: year.days.filter((d) => d.date.startsWith(key)).reduce((s, d) => s + d.commits, 0),
}));
const themeTitles = [
   ["Accounts: sign-in with passkeys", "Catalog: new product page"],
   ["Catalog: filters and facets", "Admin: roles"],
   ["Payments: Apple Pay", "Search: first version"],
   ["Orders: returns flow", "Design system: tokens"],
   ["Mobile web: faster first load", "Admin: audit log"],
   ["Inventory: multi-warehouse", "Emails: order updates"],
   ["Checkout: gift cards", "Analytics: sales dashboard"],
   ["Bug fixes and upgrades", "Docs: API reference"],
   ["Subscriptions: monthly boxes", "Search: synonyms"],
   ["Marketplace: third-party sellers", "Payments: payouts"],
   ["Checkout: one-page flow", "Inventory sync with the warehouse API"],
   ["Payments: retry failed Stripe webhooks", "Admin: bulk price editor"],
];
year.timeline = months.map((key, i) => {
   const days = year.days.filter((d) => d.date.startsWith(key));
   const rowCommits = days.reduce((s, d) => s + d.commits, 0);
   return {
      key,
      from: days[0].date,
      to: days.at(-1).date,
      commits: rowCommits,
      prs: Math.round(rowCommits / 3.1),
      lines: rowCommits * 260,
      themes: themeTitles[i],
   };
});
let best = { days: 0 };
let run = 0;
let start = null;
for (const d of year.days) {
   if (d.commits > 0) {
      run += 1;
      start ??= d.date;
      if (run > best.days) best = { days: run, from: start, to: d.date };
   } else {
      run = 0;
      start = null;
   }
}
const busiest = year.days.reduce((a, b) => (b.commits > a.commits ? b : a));
year.health = {
   ...year.health,
   speed: {
      ...year.health.speed,
      count: year.totals.prs,
      medianHours: 31,
      p90Hours: 120,
      noReview: Math.round(year.totals.prs * 0.18),
      slowest: { number: 1402, title: "Marketplace: third-party sellers", hours: 790 },
   },
   sizes: {
      S: 260,
      M: 470,
      L: 180,
      XL: 74,
      biggest: { number: 1402, title: "Marketplace: third-party sellers", lines: 12400 },
   },
   activity: activity(year.days),
   busiest: { date: busiest.date, commits: busiest.commits },
   streak: best,
   newContributors: ["Sam Okafor", "Nia Patel"],
   backlog: { start: 22, end: 65 },
   stalePrs: 2,
   quality: {
      ...year.health.quality,
      fixCommits: year.commitTypes.fix,
      reverts: 9,
      testFiles: 1210,
      codeFiles: 4630,
      topAuthor: { name: "Mira Chen", commits: year.authors[0].commits },
      humanCommits: year.authors.reduce((s, a) => s + a.commits, 0),
   },
};
for (const usage of Object.values(year.ai.tokens)) {
   usage.from = year.from;
   usage.to = year.to;
   usage.sessions = Math.round(usage.sessions * scale);
   usage.subagents = Math.round(usage.subagents * scale);
   for (const m of usage.models)
      for (const k of ["responses", "input", "output", "read", "write5m", "write1h", "usd"])
         if (m[k] !== null) m[k] = Math.round(m[k] * scale * 100) / 100;
}
write("fixture-year.json", year);
