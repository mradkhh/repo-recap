// Conclusions of a period: what works well and what needs attention. Fixed rules over the numbers
// of `collect` — no LLM, so every line can be checked against the data. Texts are in `i18n.mjs`.

/** Rule limits; `.recap.json` → `insights` overrides any of them. */
export const INSIGHT_DEFAULTS = {
   /** PR median opened → merged, hours: above — slow, below `fastPrHours` — fast. */
   slowPrHours: 48,
   fastPrHours: 24,
   /** Share of PRs merged without a review by another person. */
   noReviewShare: 0.5,
   /** Share of XL PRs (1000+ lines). */
   xlShare: 0.2,
   /** Share of `fix` commits. */
   fixShare: 0.4,
   /** Changed test files per changed code file: below — low, above `goodTestRatio` — good. */
   lowTestRatio: 0.2,
   goodTestRatio: 0.5,
   /** One person's share of commits (with 2+ people). */
   busFactorShare: 0.7,
   /** Share of commits at night (22–06) or on the weekend. */
   overtimeShare: 0.25,
   /** Fewer items than this make no conclusion. */
   minPrs: 3,
   minCommits: 10,
   /** A change waits for the next stage (beta, main) longer than this, days. */
   stageWaitDays: 3,
   /** An open PR bigger than this, lines, and open longer than `staleDays`. */
   bigOpenPrLines: 5000,
   staleDays: 14,
   /** Lines on the image. */
   max: 5,
};

/**
 * `[{ kind: "warn" | "good", key, values }]`, warnings first, at most `max`. `values` are raw
 * numbers; the locale turns them into text.
 */
export const insights = (data, overrides = {}) => {
   const o = { ...INSIGHT_DEFAULTS, ...overrides };
   const h = data.health;
   if (!h) return [];
   const out = [];
   const add = (kind, key, values = {}, weight = 1) => out.push({ kind, key, values, weight });
   const prs = data.totals.prs;
   const commits = data.totals.commits;

   if (h.speed && prs >= o.minPrs) {
      const hours = h.speed.medianHours;
      if (hours > o.slowPrHours) add("warn", "slowPrs", { hours, limit: o.slowPrHours }, 3);
      else if (hours < o.fastPrHours) add("good", "fastPrs", { hours });
      const share = h.speed.noReview / prs;
      if (share > o.noReviewShare) add("warn", "noReview", { count: h.speed.noReview, prs }, 2);
   }
   if (h.sizes && prs >= o.minPrs && h.sizes.XL / prs > o.xlShare)
      add("warn", "bigPrs", { count: h.sizes.XL, prs }, 2);

   const q = h.quality;
   if (q && commits >= o.minCommits) {
      if (q.reverts > 0) add("warn", "reverts", { count: q.reverts }, 2);
      if (q.fixCommits / commits > o.fixShare)
         add("warn", "manyFixes", { count: q.fixCommits, commits }, 2);
      if (q.codeFiles >= 5) {
         const ratio = q.testFiles / q.codeFiles;
         if (ratio < o.lowTestRatio)
            add("warn", "fewTests", { tests: q.testFiles, code: q.codeFiles }, 2);
         else if (ratio > o.goodTestRatio)
            add("good", "goodTests", { tests: q.testFiles, code: q.codeFiles });
      }
      if (q.topAuthor && q.humanCommits && q.topAuthor.commits / q.humanCommits > o.busFactorShare)
         add(
            "warn",
            "busFactor",
            { name: q.topAuthor.name, commits: q.topAuthor.commits, total: q.humanCommits },
            2,
         );
   }

   const a = h.activity;
   if (a && a.total >= o.minCommits) {
      const off = Math.max(a.night, a.weekend);
      if (off / a.total > o.overtimeShare)
         add("warn", "overtime", { night: a.night, weekend: a.weekend, total: a.total }, 1);
   }

   if (h.backlog) {
      const change = h.backlog.end - h.backlog.start;
      if (change > 0) add("warn", "backlogUp", { change, end: h.backlog.end }, 1);
      else if (change < 0) add("good", "backlogDown", { change: -change, end: h.backlog.end });
   }
   if (h.stalePrs > 0) add("warn", "stalePrs", { count: h.stalePrs }, 1);

   const f = data.inFlight;
   if (f) {
      const at = Date.parse(f.at);
      for (const gap of f.gaps ?? []) {
         if (!gap.oldest) continue;
         const days = Math.floor((at - Date.parse(gap.oldest)) / 86_400_000);
         if (days > o.stageWaitDays)
            add("warn", "stageWaiting", { to: gap.to, count: gap.items.length, days }, 2);
      }
      const big = (f.prs ?? [])
         .filter((p) => p.added + p.deleted > o.bigOpenPrLines && p.ageDays > o.staleDays)
         .sort((a, b) => b.added + b.deleted - (a.added + a.deleted))[0];
      if (big)
         add(
            "warn",
            "bigOpenPr",
            { number: big.number, lines: big.added + big.deleted, days: big.ageDays },
            1,
         );
   }

   if (h.streak?.days >= 5 && h.streak.days >= Math.min(data.days.length, 7))
      add("good", "streak", { days: h.streak.days });
   if (h.newContributors?.length)
      add("good", "newPeople", { count: h.newContributors.length, names: h.newContributors });
   if (data.totals.added + data.totals.deleted > 0 && data.totals.deleted > data.totals.added)
      add("good", "cleanup", { deleted: data.totals.deleted - data.totals.added });

   const warns = out.filter((i) => i.kind === "warn").sort((x, y) => y.weight - x.weight);
   const goods = out.filter((i) => i.kind === "good");
   // Keep at least one good line when there is one, so the list is not only bad news
   const room = Math.max(0, o.max - Math.min(goods.length, 1));
   const shown = [...warns.slice(0, room), ...goods].slice(0, o.max);
   return shown.map(({ kind, key, values }) => ({ kind, key, values }));
};
