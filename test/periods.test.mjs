import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { insights } from "../src/insights.mjs";
import {
   activityGrid,
   busiestDay,
   longestStreak,
   median,
   percentile,
   prSizes,
   prSpeed,
} from "../src/metrics.mjs";
import {
   bucketKeys,
   bucketOf,
   localParts,
   periodRange,
   periodSlug,
   searchWindows,
   timelineRanges,
} from "../src/period.mjs";
import { renderHtml, slideNames } from "../src/render.mjs";

const load = (name) =>
   JSON.parse(readFileSync(new URL(`../examples/${name}`, import.meta.url), "utf8"));

test("period range: day, week, month, year", () => {
   const today = "2026-12-19";
   assert.deepEqual(periodRange({ period: "day", today }).days, ["2026-12-19"]);
   assert.equal(periodRange({ period: "day", today, from: "2026-12-01" }).to, "2026-12-01");
   const week = periodRange({ today });
   assert.deepEqual([week.period, week.from, week.to], ["week", "2026-12-14", "2026-12-19"]);
   const month = periodRange({ period: "month", today });
   assert.deepEqual([month.from, month.to, month.days.length], ["2026-12-01", "2026-12-19", 19]);
   // A past month snaps to its 1st and ends on its last day; leap February
   const feb = periodRange({ period: "month", today: "2028-12-31", from: "2028-02-10" });
   assert.deepEqual([feb.from, feb.to], ["2028-02-01", "2028-02-29"]);
   assert.equal(periodRange({ period: "month", today, from: "2026-02-03" }).to, "2026-02-28");
   const year = periodRange({ period: "year", today });
   assert.deepEqual([year.from, year.to], ["2026-01-01", "2026-12-19"]);
   assert.equal(periodRange({ period: "year", today, from: "2025-06-01" }).to, "2025-12-31");
   assert.equal(periodRange({ period: "year", today, to: "2026-03-31" }).to, "2026-03-31");
   assert.throws(() => periodRange({ period: "quarter", today }), /Unknown period/);
});

test("period slug: output folder names", () => {
   assert.equal(periodSlug({ period: "week", from: "2026-12-14" }), "2026-12-14");
   assert.equal(periodSlug({ period: "day", from: "2026-12-19" }), "day-2026-12-19");
   assert.equal(periodSlug({ period: "month", from: "2026-12-01" }), "month-2026-12");
   assert.equal(periodSlug({ period: "year", from: "2026-01-01" }), "year-2026");
   assert.equal(periodSlug({ from: "2026-12-14" }), "2026-12-14");
});

test("buckets: hours, days, months; local time zone", () => {
   assert.equal(bucketKeys("day", ["2026-12-19"]).length, 24);
   assert.deepEqual(bucketKeys("year", ["2026-01-31", "2026-02-01"]), ["2026-01", "2026-02"]);
   // 23:30 UTC is 04:30 the next day in Tashkent
   const moment = localParts("2026-01-31T23:30:00Z", "Asia/Tashkent");
   assert.deepEqual(moment, { date: "2026-02-01", hour: 4 });
   assert.equal(bucketOf("day", moment), "04");
   assert.equal(bucketOf("year", moment), "2026-02");
   assert.equal(bucketOf("month", moment), "2026-02-01");
   assert.equal(localParts("2026-06-01T00:10:00Z", "UTC").hour, 0);
});

test("timeline rows: weeks of a month, months of a year", () => {
   const month = periodRange({ period: "month", today: "2026-12-31", from: "2026-12-01" });
   const weeks = timelineRanges("month", month.days);
   assert.deepEqual(weeks[0], { key: "2026-11-30", from: "2026-12-01", to: "2026-12-06" });
   assert.equal(weeks.at(-1).to, "2026-12-31");
   assert.equal(weeks.length, 5);
   const year = periodRange({ period: "year", today: "2026-12-31" });
   assert.equal(timelineRanges("year", year.days).length, 12);
   assert.deepEqual(timelineRanges("week", ["2026-12-14"]), []);
});

test("search windows: one per month, one day wider", () => {
   assert.deepEqual(searchWindows("2026-12-14", "2026-12-20"), ["2026-12-13..2026-12-21"]);
   const year = searchWindows("2026-01-01", "2026-12-31");
   assert.equal(year.length, 12);
   assert.equal(year[0], "2025-12-31..2026-02-01");
   assert.equal(year[1], "2026-01-31..2026-03-01");
   assert.equal(year.at(-1), "2026-11-30..2027-01-01");
});

test("median and percentile", () => {
   assert.equal(median([]), null);
   assert.equal(median([3, 1, 2]), 2);
   assert.equal(median([4, 1, 2, 3]), 2.5);
   assert.equal(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 90), 9);
   assert.equal(percentile([5], 90), 5);
});

test("PR speed and size", () => {
   const prs = [
      {
         number: 1,
         title: "a",
         createdAt: "2026-12-14T08:00:00Z",
         mergedAt: "2026-12-14T10:00:00Z",
         reviewers: 1,
         reviews: 2,
         lines: 20,
      },
      {
         number: 2,
         title: "b",
         createdAt: "2026-12-14T08:00:00Z",
         mergedAt: "2026-12-16T08:00:00Z",
         reviewers: 0,
         reviews: 0,
         lines: 400,
      },
      {
         number: 3,
         title: "c",
         createdAt: "2026-12-15T08:00:00Z",
         mergedAt: "2026-12-15T14:00:00Z",
         reviewers: 2,
         reviews: 1,
         lines: 2500,
      },
   ];
   const speed = prSpeed(prs);
   assert.equal(speed.medianHours, 6);
   assert.equal(speed.slowest.number, 2);
   assert.equal(speed.slowest.hours, 48);
   assert.equal(speed.noReview, 1);
   assert.equal(speed.reviewsPerPr, 1);
   assert.equal(prSpeed([]), null);
   const sizes = prSizes(prs);
   assert.deepEqual([sizes.S, sizes.M, sizes.L, sizes.XL], [1, 0, 1, 1]);
   assert.equal(sizes.biggest.number, 3);
});

test("activity grid, streak, busiest day", () => {
   const a = activityGrid([
      { date: "2026-12-14", hour: 10 }, // Monday
      { date: "2026-12-19", hour: 23 }, // Saturday night
      { date: "2026-12-20", hour: 3 }, // Sunday night
   ]);
   assert.equal(a.grid[0][10], 1);
   assert.equal(a.grid[5][23], 1);
   assert.deepEqual([a.weekend, a.night, a.total], [2, 2, 3]);
   const days = ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17"];
   const counts = { "2026-12-14": 2, "2026-12-15": 0, "2026-12-16": 5, "2026-12-17": 1 };
   assert.deepEqual(longestStreak(days, counts), { days: 2, from: "2026-12-16", to: "2026-12-17" });
   assert.deepEqual(busiestDay(days, counts), { date: "2026-12-16", commits: 5 });
   assert.equal(busiestDay(days, {}), null);
});

const healthy = () => {
   const data = load("fixture.json");
   data.totals = { ...data.totals, prs: 10, commits: 50, added: 100, deleted: 50 };
   delete data.inFlight;
   data.health = {
      speed: { medianHours: 30, noReview: 1, p90Hours: 40, reviewsPerPr: 1 },
      sizes: { S: 5, M: 4, L: 1, XL: 0 },
      activity: { grid: [], night: 2, weekend: 2, total: 50 },
      streak: { days: 3 },
      newContributors: [],
      backlog: { start: 10, end: 10 },
      stalePrs: 0,
      quality: {
         fixCommits: 5,
         reverts: 0,
         testFiles: 3,
         codeFiles: 10,
         topAuthor: null,
         humanCommits: 50,
      },
   };
   return data;
};
const keys = (data, o) => insights(data, o).map((i) => i.key);

test("insights: quiet numbers give no lines", () => {
   assert.deepEqual(keys(healthy()), []);
   const data = healthy();
   delete data.health;
   assert.deepEqual(insights(data), []);
});

test("insights: each rule on both sides of its limit", () => {
   const cases = [
      [
         "slowPrs",
         (d) => (d.health.speed.medianHours = 49),
         (d) => (d.health.speed.medianHours = 48),
      ],
      [
         "fastPrs",
         (d) => (d.health.speed.medianHours = 23),
         (d) => (d.health.speed.medianHours = 24),
      ],
      ["noReview", (d) => (d.health.speed.noReview = 6), (d) => (d.health.speed.noReview = 5)],
      ["bigPrs", (d) => (d.health.sizes.XL = 3), (d) => (d.health.sizes.XL = 2)],
      ["reverts", (d) => (d.health.quality.reverts = 1), () => {}],
      [
         "manyFixes",
         (d) => (d.health.quality.fixCommits = 21),
         (d) => (d.health.quality.fixCommits = 20),
      ],
      [
         "fewTests",
         (d) => (d.health.quality.testFiles = 1),
         (d) => (d.health.quality.testFiles = 2),
      ],
      [
         "goodTests",
         (d) => (d.health.quality.testFiles = 6),
         (d) => (d.health.quality.testFiles = 5),
      ],
      [
         "busFactor",
         (d) => (d.health.quality.topAuthor = { name: "Mira", commits: 36 }),
         (d) => (d.health.quality.topAuthor = { name: "Mira", commits: 35 }),
      ],
      ["overtime", (d) => (d.health.activity.night = 13), (d) => (d.health.activity.night = 12)],
      ["backlogUp", (d) => (d.health.backlog.end = 11), () => {}],
      ["backlogDown", (d) => (d.health.backlog.end = 9), () => {}],
      ["stalePrs", (d) => (d.health.stalePrs = 1), () => {}],
      ["newPeople", (d) => (d.health.newContributors = ["Nia"]), () => {}],
      ["cleanup", (d) => (d.totals.deleted = 101), (d) => (d.totals.deleted = 100)],
   ];
   for (const [key, on, off] of cases) {
      const yes = healthy();
      on(yes);
      assert.ok(keys(yes).includes(key), `${key} on`);
      const no = healthy();
      off(no);
      assert.ok(!keys(no).includes(key), `${key} off`);
   }
});

test("insights: limits from the config; few PRs make no PR conclusion", () => {
   const data = healthy();
   data.health.speed.medianHours = 30;
   assert.ok(keys(data, { slowPrHours: 24 }).includes("slowPrs"));
   data.totals.prs = 2;
   data.health.speed.medianHours = 100;
   assert.ok(!keys(data).includes("slowPrs"));
});

test("insights: at most five, warnings first, one good line kept", () => {
   const data = healthy();
   Object.assign(data.health.speed, { medianHours: 100, noReview: 9 });
   data.health.sizes.XL = 5;
   Object.assign(data.health.quality, { reverts: 2, fixCommits: 30, testFiles: 0 });
   data.health.stalePrs = 3;
   data.health.newContributors = ["Nia"];
   const list = insights(data);
   assert.equal(list.length, 5);
   assert.equal(list[0].key, "slowPrs");
   assert.equal(list.at(-1).kind, "good");
});

const clean = (html) => !/NaN|undefined|Infinity|\[object/.test(html);

test("HTML: a week gets the health image, a year the timeline too", () => {
   const week = load("fixture.json");
   assert.deepEqual(slideNames(week), [
      "01-overview",
      "02-team",
      "03-health",
      "05-inflight",
      "06-ai",
   ]);
   const year = load("fixture-year.json");
   assert.deepEqual(slideNames(year), [
      "01-overview",
      "02-team",
      "03-health",
      "04-timeline",
      "05-inflight",
      "06-ai",
   ]);
   for (const lang of ["uz", "en"]) {
      assert.ok(clean(renderHtml(week, { lang })), `week ${lang}`);
      assert.ok(clean(renderHtml(year, { lang })), `year ${lang}`);
   }
   const en = renderHtml(year, { lang: "en" });
   assert.ok(en.includes("Year in review"));
   assert.ok(en.includes("Commits per month"));
   assert.ok(en.includes("Year timeline"));
   assert.ok(en.includes(">6/6<"));
   assert.ok(renderHtml(year, { lang: "uz" }).includes("Yil yakuni"));
});

test("HTML: a day has 24 hour columns; a month labels its days", () => {
   const day = load("fixture.json");
   day.period = "day";
   day.from = day.to = "2026-12-17";
   day.days = [{ date: "2026-12-17", commits: 24 }];
   day.buckets = Array.from({ length: 24 }, (_, h) => ({
      key: String(h).padStart(2, "0"),
      commits: h >= 9 && h < 19 ? 2 : 0,
   }));
   const html = renderHtml(day, { lang: "en" });
   assert.ok(html.includes("Day in review"));
   assert.ok(html.includes("Commits per hour"));
   assert.ok(html.includes("commits by hour"));
   assert.ok(!slideNames(day).includes("04-timeline"));
   assert.ok(clean(html));

   const month = load("fixture.json");
   month.period = "month";
   month.timeline = [
      {
         key: "2026-12-14",
         from: "2026-12-14",
         to: "2026-12-20",
         commits: 96,
         prs: 31,
         lines: 100,
         themes: ["Checkout"],
      },
   ];
   const mhtml = renderHtml(month, { lang: "en" });
   assert.ok(mhtml.includes("Month timeline"));
   assert.ok(mhtml.includes("Dec 14–20"));
});
