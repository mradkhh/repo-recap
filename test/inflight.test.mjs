import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
   authorTotals,
   candidateBranches,
   collectInFlight,
   prOfSubject,
   stageNames,
   waitingChanges,
} from "../src/inflight.mjs";
import { insights } from "../src/insights.mjs";
import { renderHtml, slideNames } from "../src/render.mjs";

const load = (name) =>
   JSON.parse(readFileSync(new URL(`../examples/${name}`, import.meta.url), "utf8"));

test("stage names: config first, else branch and prod", () => {
   assert.deepEqual(stageNames({ stages: ["dev", "beta", "main"], branch: "dev" }), [
      "dev",
      "beta",
      "main",
   ]);
   assert.deepEqual(stageNames({ branch: "dev", prod: "main" }), ["dev", "main"]);
   assert.deepEqual(stageNames({ branch: "main" }), ["main"]);
   assert.deepEqual(stageNames({ branch: "main", prod: "main" }), ["main"]);
});

test("PR number and title from a squash subject", () => {
   assert.deepEqual(prOfSubject("fix(moliya): matnlar (#1247) (#1249)"), {
      number: 1249,
      title: "fix(moliya): matnlar",
   });
   assert.deepEqual(prOfSubject("chore: bump"), { number: null, title: "chore: bump" });
});

test("waiting changes and the oldest one", () => {
   const { items, oldest } = waitingChanges([
      { date: "2026-12-19T21:11:32+05:00", subject: "b (#2)" },
      { date: "2026-12-18T10:00:00+05:00", subject: "a (#1)" },
   ]);
   assert.deepEqual(
      items.map((i) => i.number),
      [2, 1],
   );
   assert.equal(oldest, "2026-12-18T10:00:00+05:00");
   assert.deepEqual(waitingChanges([]), { items: [], oldest: null });
});

test("candidate branches: no stages, HEAD, open or finished PR heads, old branches", () => {
   const refs = [
      { name: "origin", date: "2026-12-19T10:00:00Z" },
      { name: "origin/HEAD", date: "2026-12-19T10:00:00Z" },
      { name: "origin/dev", date: "2026-12-19T10:00:00Z" },
      { name: "origin/1212-orpc", date: "2026-12-19T10:00:00Z" },
      { name: "origin/1206-done", date: "2026-12-19T10:00:00Z" },
      { name: "origin/spike/cache", date: "2026-12-19T10:00:00Z" },
      { name: "origin/old", date: "2026-11-01T10:00:00Z" },
      { name: "upstream/x", date: "2026-12-19T10:00:00Z" },
   ];
   const found = candidateBranches(refs, {
      remote: "origin",
      stages: ["dev", "beta", "main"],
      openHeads: ["1212-orpc"],
      doneHeads: ["1206-done"],
      inRange: (iso) => iso >= "2026-12-14",
   });
   assert.deepEqual(
      found.map((r) => r.branch),
      ["spike/cache"],
   );
});

test("author totals: each commit once, lines by owner, bots out", () => {
   const shared = { sha: "s1", author: "Mira Chen" };
   const people = authorTotals(
      [
         {
            number: 1,
            owner: "mira",
            added: 100,
            deleted: 10,
            commits: [shared, { sha: "s2", author: "Leo" }],
         },
         { number: 2, owner: "mira", added: 50, deleted: 5, commits: [shared] },
         {
            branch: "x",
            owner: "renovate[bot]",
            added: 9,
            deleted: 9,
            commits: [{ sha: "s3", author: "renovate[bot]" }],
         },
      ],
      {
         loginOf: (name) => ({ "Mira Chen": "mira", Leo: "leopark" })[name] ?? name,
         isBot: (login) => /\[bot\]$/.test(login),
         nameOf: (login) => login.toUpperCase(),
      },
   );
   assert.deepEqual(people, [
      { login: "mira", name: "MIRA", commits: 1, added: 150, deleted: 15, prs: 2 },
      { login: "leopark", name: "LEOPARK", commits: 1, added: 0, deleted: 0, prs: 0 },
   ]);
});

test("collectInFlight: chain, open PRs and branches from fake git and gh", () => {
   const trees = { "origin/dev": "t2", "origin/beta": "t1", "origin/main": "t1" };
   const git = {
      run: (...args) => {
         if (args[0] === "rev-parse" && args[1].endsWith("^{tree}"))
            return trees[args[1].replace("^{tree}", "")] ?? "";
         if (args[0] === "rev-parse") return "sha";
         if (args[0] === "merge-base") return "base";
         if (args[0] === "log") return "2026-12-19T12:00:00Z";
         throw new Error(args.join(" "));
      },
      lines: (...args) => {
         if (args[0] === "log") return ["2026-12-19T21:11:32+05:00\tfix: b (#1249)"];
         if (args[0] === "for-each-ref")
            return [
               "origin/dev\t2026-12-19T10:00:00Z",
               "origin/1212-orpc\t2026-12-19T10:00:00Z",
               "origin/spike\t2026-12-19T10:00:00Z",
            ];
         return [];
      },
   };
   const gh = (args) => {
      if (args[0] === "api") throw new Error("rate limit");
      if (args.includes("open"))
         return [
            {
               number: 1212,
               title: "oRPC (#1165)",
               author: { login: "mradkhh", name: "Adhambek" },
               isDraft: true,
               createdAt: "2026-12-18T10:00:00Z",
               updatedAt: "2026-12-19T10:00:00Z",
               headRefName: "1212-orpc",
               additions: 1,
               deletions: 1,
               isCrossRepository: false,
            },
         ];
      return [{ headRefName: "1212-orpc", state: "OPEN" }];
   };
   const f = collectInFlight({
      git,
      gh,
      slug: "o/r",
      remote: "origin",
      branch: "dev",
      stages: ["dev", "beta", "main"],
      inRange: (iso) => iso >= "2026-12-14",
      readCommits: ([tip]) =>
         tip === "origin/1212-orpc"
            ? [
                 { sha: "a", author: "Adhambek", date: "2026-12-19T10:00:00Z" },
                 { sha: "b", author: "Adhambek", date: "2026-12-19T11:00:00Z" },
              ]
            : [{ sha: "c", author: "Adhambek", date: "2026-12-19T12:00:00Z" }],
      lines: () => ({ added: 100, deleted: 20 }),
      loginOf: (name) => `git:${name}`,
      isBot: () => false,
      now: "2026-12-19T18:00:00Z",
   });
   assert.deepEqual(
      f.stages.map((s) => [s.name, s.last.kind]),
      [
         ["dev", "commit"],
         ["beta", "commit"],
         ["main", "commit"],
      ],
   );
   assert.equal(f.gaps[0].items[0].number, 1249);
   assert.equal(f.gaps[1].equal, true);
   assert.equal(f.prs[0].title, "oRPC");
   assert.equal(f.prs[0].commitsInRange, 2);
   assert.equal(f.prs[0].added, 100);
   assert.deepEqual(
      f.branches.map((b) => [b.branch, b.owner]),
      [["spike", "mradkhh"]],
   );
   assert.equal(f.commits, 3);
   assert.deepEqual(f.authors[0], {
      login: "mradkhh",
      name: "Adhambek",
      commits: 3,
      added: 200,
      deleted: 40,
      prs: 1,
   });
});

test("insights: a waiting stage and a huge old open PR", () => {
   const data = load("fixture.json");
   const keys = (d) => insights(d, { max: 10 }).map((i) => i.key);
   assert.ok(!keys(data).includes("stageWaiting"));
   assert.ok(keys(data).includes("bigOpenPr"));
   data.inFlight.gaps[0].oldest = "2026-12-15T10:00:00Z";
   assert.ok(keys(data).includes("stageWaiting"));
   data.inFlight.prs = data.inFlight.prs.filter((p) => p.number !== 2311);
   assert.ok(!keys(data).includes("bigOpenPr"));
});

test("HTML: the in-flight image and when it is left out", () => {
   const data = load("fixture.json");
   const en = renderHtml(data, { lang: "en" });
   assert.ok(en.includes("In flight"));
   assert.ok(en.includes("4 PRs waiting"));
   assert.ok(en.includes("✓ in sync"));
   assert.ok(en.includes("#2402"));
   assert.ok(en.includes("+1 more PRs"));
   assert.ok(!/NaN|undefined|Infinity|\[object/.test(en));
   const uz = renderHtml(data, { lang: "uz" });
   assert.ok(uz.includes("Yo'ldagi ishlar"));
   assert.ok(uz.includes("4 PR kutmoqda"));
   data.inFlight.prs = [];
   data.inFlight.branches = [];
   data.inFlight.gaps = data.inFlight.gaps.map((g) => ({ ...g, equal: true, items: [] }));
   assert.ok(!slideNames(data).includes("05-inflight"));
   delete data.inFlight;
   assert.ok(!slideNames(data).includes("05-inflight"));
});
