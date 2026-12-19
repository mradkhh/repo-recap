import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { aggregate, usageCost } from "../src/ai.mjs";
import {
   aiModels,
   anyMatch,
   areaOf,
   byArea,
   chipCounts,
   commitType,
   countByDay,
   isTestFile,
   labelCounts,
   linkedIssues,
   localDate,
   mergeTitle,
   parseNumstat,
   prSegments,
   sumLines,
   themeGroups,
   themeLink,
   themeOf,
   topFiles,
   weekRange,
} from "../src/collect.mjs";
import { DEFAULTS, loadConfig } from "../src/config.mjs";
import { autoHighlight, parseLlm, pickThemes, writeHighlights } from "../src/highlights.mjs";
import { locale } from "../src/i18n.mjs";
import { mergeUsage, modelLabel, renderHtml, SLIDE_NAMES, slideNames } from "../src/render.mjs";

const fixture = () =>
   JSON.parse(readFileSync(new URL("../examples/fixture.json", import.meta.url), "utf8"));

test("week: Monday to today, no future days", () => {
   const range = weekRange({ today: "2026-12-18" });
   assert.equal(range.from, "2026-12-14");
   assert.equal(range.to, "2026-12-18");
   assert.equal(range.days.length, 5);
});

test("week: a past week runs to Sunday; on Sunday it is still that week", () => {
   assert.equal(weekRange({ today: "2026-12-18", from: "2026-12-07" }).to, "2026-12-13");
   assert.equal(weekRange({ today: "2026-12-20" }).from, "2026-12-14");
   assert.throws(() => weekRange({ today: "2026-12-18", from: "2026-12-18", to: "2026-12-17" }));
});

test("day is counted in the given time zone", () => {
   assert.equal(localDate("2026-12-13T20:00:00Z", "Asia/Tashkent"), "2026-12-14");
   assert.equal(localDate("2026-12-14T18:59:59Z", "Asia/Tashkent"), "2026-12-14");
   assert.equal(localDate("2026-12-14T03:00:00Z", "America/Los_Angeles"), "2026-12-13");
});

test("generated files are counted apart from hand-written lines", () => {
   const isGenerated = anyMatch(DEFAULTS.generated);
   for (const file of [
      "pnpm-lock.yaml",
      "web/package-lock.json",
      "src-tauri/Cargo.lock",
      "src/database/drizzle/meta/0239_snapshot.json",
      "src/routeTree.gen.ts",
      "dist/index.js",
   ])
      assert.ok(isGenerated(file), file);
   assert.ok(!isGenerated("src/database/drizzle/0239_salary.sql"));
   const rows = parseNumstat([
      "10\t2\tapps/web/a.tsx",
      "43000\t0\tpnpm-lock.yaml",
      "-\t-\tapps/web/logo.png",
   ]);
   assert.deepEqual(sumLines(rows, isGenerated), {
      added: 10,
      deleted: 2,
      files: 2,
      generatedAdded: 43000,
   });
});

test("bots: GitHub Apps and bot accounts, never people", () => {
   const isBot = anyMatch(DEFAULTS.bots);
   for (const login of ["app/hono-kun", "dependabot[bot]", "github-actions[bot]", "renovate"])
      assert.ok(isBot(login), login);
   for (const login of ["mira", "botanist", "app-dev", "renovated"])
      assert.ok(!isBot(login), login);
});

test("area: monorepo packages apart, root files together", () => {
   assert.equal(areaOf("apps/web/src/a.tsx"), "apps/web");
   assert.equal(areaOf("packages/contracts/src/x.ts"), "packages/contracts");
   assert.equal(areaOf("crates/core/src/lib.rs"), "crates/core");
   assert.equal(areaOf("scripts/run.mjs"), "scripts");
   assert.equal(areaOf("package.json"), "root");
});

test("area: the largest ones, the rest in «other»", () => {
   const rows = parseNumstat([
      "50\t0\tapps/web/a",
      "20\t5\tdocs/b.md",
      "3\t0\tscripts/c",
      "1\t1\tx",
   ]);
   assert.deepEqual(
      byArea(rows, () => false, 2),
      [
         { area: "apps/web", added: 50, deleted: 0 },
         { area: "other", count: 3, added: 24, deleted: 6 },
      ],
   );
});

test("test files across languages", () => {
   for (const file of [
      "apps/web/src/a.test.tsx",
      "src/salaries.int.spec.ts",
      "pkg/api/handler_test.go",
      "tests/test_api.py",
      "spec/models/user_spec.rb",
      "scripts/recap/test.mjs",
   ])
      assert.ok(isTestFile(file), file);
   assert.ok(!isTestFile("apps/web/src/testing.ts"));
});

test("chips: count of added files and the span of their numbers", () => {
   const files = [
      "db/migrations/0041_users.sql",
      "db/migrations/0043_orders.sql",
      "docs/adr/0017-queues.md",
      "src/a.test.ts",
      "src/b.ts",
   ];
   assert.deepEqual(chipCounts(files, DEFAULTS.chips), [
      { label: "migrations", count: 2, span: "0041–0043" },
      { label: "adrs", count: 1, span: "0017" },
      { label: "tests", count: 1, span: "" },
   ]);
});

test("commit type: Conventional Commits, the rest is «other»", () => {
   assert.equal(commitType("feat(web): new cart"), "feat");
   assert.equal(commitType("perf(api): cache"), "refactor");
   assert.equal(commitType("ci: cache"), "chore");
   assert.equal(commitType('Revert "feat(web): x"'), "other");
   assert.equal(commitType("Checkout: one page (#212)"), "other");
});

test("AI trailer: a provider address or a known tool, never a person", () => {
   assert.deepEqual(
      aiModels(
         "Claude Sonnet 5.5 <noreply@anthropic.com>\x1fMira Chen <mira@example.com>\x1fGemini <noreply@google.com>",
      ),
      ["Claude Sonnet 5.5", "Gemini"],
   );
   assert.deepEqual(aiModels(""), []);
});

test("closed issues by label group, ignored prefixes left out", () => {
   const issues = [
      { labels: ["area:web", "area:api"] },
      { labels: ["stage:done", "bug", "area:web"] },
      { labels: ["bug"] },
   ];
   assert.deepEqual(labelCounts(issues, ["stage"]), [
      { label: "area", count: 2 },
      { label: "bug", count: 2 },
   ]);
});

test("PR → issues: branch prefix, (#N) in the title, closing keywords", () => {
   assert.deepEqual(
      linkedIssues({
         number: 300,
         title: "feat(web): cart (#212)",
         headRefName: "205-cart",
         body: "Closes #230, fixes #241 and refs #999",
      }),
      [205, 212, 230, 241],
   );
});

test("theme: a theme label wins, a ticket climbs to the top parent", () => {
   const epic = { number: 10, title: "Checkout: one page", labels: ["epic"], parent: null };
   const ticket = { number: 11, title: "Guest checkout", labels: [], parent: epic };
   assert.deepEqual(themeOf([ticket]), { number: 10, title: "Checkout: one page", map: null });
   assert.deepEqual(themeOf([{ ...ticket, parent: null }, epic], ["epic"]).number, 10);
   assert.equal(themeOf([]), null);
   assert.equal(themeLink("- Map: [Roadmap](https://github.com/o/r/issues/959). …", "Map:"), 959);
   assert.equal(themeLink("Map: #77", "Map:"), 77);
   assert.equal(themeLink("no link", "Map:"), null);
   assert.equal(themeLink("Map: #77", ""), null);
});

test("theme groups: two themes under one linked parent become one line", () => {
   const map = { number: 959, title: "Design system" };
   const pr = (number, author, theme) => ({
      number,
      title: `t${number}`,
      author,
      added: 1,
      deleted: 0,
      theme,
   });
   const groups = themeGroups([
      pr(1, "x", { number: 971, title: "States", map }),
      pr(2, "x", { number: 972, title: "Dialogs", map }),
      pr(3, "x", { number: 743, title: "App", map: { number: 618, title: "Speed" } }),
      pr(4, "y", null),
   ]);
   assert.deepEqual(
      groups.map((g) => [g.author, g.number, g.prs.length]),
      [
         ["x", 959, 2],
         ["x", 743, 1],
         ["y", 4, 1],
      ],
   );
});

test("work without PRs: branch merge titles and the largest files", () => {
   assert.equal(mergeTitle("Merge branch 'claude/garage-band'"), "garage band");
   assert.equal(mergeTitle("Merge branch 'refs/heads/claude/x-y'"), "x y");
   assert.equal(mergeTitle("Merge refs/heads/main: conflicts resolved"), "conflicts resolved");
   assert.equal(mergeTitle("Roof joins the wall"), "Roof joins the wall");
   const rows = parseNumstat(["5\t0\ta.ts", "90\t10\tsrc/b.ts", "1000\t0\tpnpm-lock.yaml"]);
   assert.deepEqual(
      topFiles(rows, anyMatch(DEFAULTS.generated)).map((f) => f.file),
      ["src/b.ts", "a.ts"],
   );
});

test("area: one dominant folder is split one level deeper", () => {
   const rows = parseNumstat(["80\t0\tsrc/rooms/a.ts", "15\t0\tsrc/bim/b.ts", "5\t0\ttools/c.ts"]);
   assert.deepEqual(
      byArea(rows, () => false).map((a) => a.area),
      ["src/rooms", "src/bim", "tools"],
   );
});

test("HTML: a repo without PRs and issues", () => {
   const data = fixture();
   Object.assign(data.totals, { prs: 0, merges: 4, issuesOpened: 0, issuesClosed: 0 });
   data.closedLabels = [];
   data.commitTypes = { other: 96 };
   data.topFiles = [{ file: "src/rooms/Rooms.tsx", added: 900, deleted: 100 }];
   data.highlights.items[0] = {
      author: "mira",
      number: null,
      prs: 12,
      kind: "day",
      date: "2026-12-17",
      head: "Roof",
      text: "x",
   };
   const html = renderHtml(data, { lang: "en" });
   assert.ok(html.includes("branches merged"));
   assert.ok(html.includes("active days"));
   assert.ok(html.includes("Most changed files"));
   assert.ok(!html.includes("Commit types"));
   assert.ok(html.includes("Th · 12 commits"));
   assert.ok(html.includes("commits grouped by branch and day"));
});

test("PR segments: squash is one commit, rebase several", () => {
   const firstParent = [
      { sha: "a1", parent: "base" },
      { sha: "b1", parent: "a1" },
      { sha: "b2", parent: "b1" },
      { sha: "b3", parent: "b2" },
   ];
   const segments = prSegments(firstParent, [
      { number: 1, mergeCommit: "a1" },
      { number: 2, mergeCommit: "b3" },
   ]);
   assert.deepEqual(segments.get(1), { base: "base", head: "a1" });
   assert.deepEqual(segments.get(2), { base: "a1", head: "b3" });
});

test("count by day drops dates outside the range", () => {
   assert.deepEqual(countByDay(["2026-12-14", "2026-12-15"], ["2026-12-14", "2026-12-13"]), {
      "2026-12-14": 1,
      "2026-12-15": 0,
   });
});

test("config: file overrides defaults, flags override the file, empty flags do not", () => {
   const config = loadConfig("/nonexistent", { lang: "en", ref: undefined, aiPaths: [] });
   assert.equal(config.lang, "en");
   assert.equal(config.ref, "");
   assert.deepEqual(config.aiPaths, []);
});

test("number, date and token formats in both languages", () => {
   const uz = locale("uz");
   const en = locale("en");
   assert.equal(uz.number(78930), "78\u00a0930");
   assert.equal(en.number(78930), "78,930");
   assert.equal(uz.short(78930), "78,9\u00a0ming");
   assert.equal(en.short(78930), "78.9k");
   assert.equal(en.short(2518), "2,518");
   assert.equal(uz.tokens(1_516_424_348), "1,52\u00a0mlrd");
   assert.equal(en.tokens(1_516_424_348), "1.52B");
   assert.equal(en.tokens(781_000_000), "781M");
   assert.equal(en.tokens(51_100_000), "51.1M");
   assert.equal(en.percent(967, 1000), "96.7%");
   assert.equal(en.percent(1, 0), "0%");
   assert.equal(uz.range("2026-12-14", "2026-12-18"), "2026-yil 14–18-dekabr");
   assert.equal(uz.range("2026-12-28", "2027-01-03"), "2026-yil 28-dekabr – 2027-yil 3-yanvar");
   assert.equal(en.range("2026-12-14", "2026-12-18"), "Dec 14–18, 2026");
   assert.equal(en.range("2026-11-30", "2026-12-06"), "Nov 30 – Dec 6, 2026");
   assert.throws(() => locale("de"));
});

test("AI tokens: a response once, only the repo folder, only the week", () => {
   const line = (over) => ({
      type: "assistant",
      timestamp: "2026-12-15T10:00:00Z",
      cwd: "/r/shop/.claude/worktrees/x",
      sessionId: "s1",
      requestId: "q1",
      message: {
         id: "m1",
         model: "claude-opus-5-5",
         usage: {
            input_tokens: 10,
            output_tokens: 100,
            cache_read_input_tokens: 1000,
            cache_creation_input_tokens: 300,
            cache_creation: { ephemeral_1h_input_tokens: 100 },
         },
      },
      ...over,
   });
   const result = aggregate(
      [
         line({}),
         line({}), // the second content block of the same response
         line({ cwd: "/r/shop-other" }), // looks like the prefix, another folder
         line({ requestId: "q2", message: { id: "m2", model: "<synthetic>", usage: {} } }),
         line({
            requestId: "q3",
            timestamp: "2026-12-13T10:00:00Z",
            message: { id: "m3", model: "claude-opus-5-5", usage: { output_tokens: 5 } },
         }),
         line({
            requestId: "q4",
            isSidechain: true,
            agentId: "a1",
            message: { id: "m4", model: "local/qwen", usage: { output_tokens: 7 } },
         }),
      ],
      { from: "2026-12-14", to: "2026-12-20", tz: "Europe/Berlin", prefixes: ["/r/shop"] },
   );
   const opus = result.models.find((m) => m.model === "claude-opus-5-5");
   assert.deepEqual(
      { ...opus, usd: Math.round(opus.usd * 1e6) },
      {
         model: "claude-opus-5-5",
         responses: 1,
         input: 10,
         output: 100,
         read: 1000,
         write5m: 200,
         write1h: 100,
         usd: 4040,
      },
   );
   assert.equal(result.models.find((m) => m.model === "local/qwen").usd, null);
   assert.equal(result.sessions, 1);
   assert.equal(result.subagents, 1);
});

test("Haiku price: a long prompt costs 5×", () => {
   const row = { input: 0, output: 0, read: 200_000, write5m: 0, write1h: 0 };
   assert.equal(usageCost("claude-haiku-5-5", row), (5 * 200_000 * 0.01) / 1e6);
   assert.equal(usageCost("local/qwen", row), null);
});

test("token exports of several machines add up per model", () => {
   const usage = mergeUsage(fixture().ai.tokens);
   assert.equal(usage.sessions, 68);
   assert.equal(usage.subagents, 17);
   const sonnet = usage.models.find((m) => m.model === "claude-sonnet-5-5");
   assert.equal(sonnet.responses, 5700);
   assert.equal(Math.round(sonnet.usd * 100), 8382);
});

test("highlights: up to 7 per author, a broken LLM answer falls back", () => {
   const themes = Array.from({ length: 9 }, (_, i) => ({
      author: "x",
      number: 100 + i,
      title: `Theme ${i}: text ${i}`,
      prs: [{ number: i, title: "t" }],
   }));
   assert.equal(pickThemes(themes).length, 7);
   assert.deepEqual(autoHighlight(themes[0]), {
      author: "x",
      number: 100,
      prs: 1,
      head: "Theme 0",
      text: "text 0",
   });
   const picked = pickThemes(themes);
   const items = parseLlm('Here: {"g1": {"head": "New name", "text": "short text"}}', picked);
   assert.equal(items[0].head, "New name");
   assert.equal(items[0].number, 100);
   assert.equal(items[1].head, "Theme 1");
   assert.equal(parseLlm("no answer", picked)[0].head, "Theme 0");
   const failing = () => {
      throw new Error("claude not found");
   };
   const stderr = process.stderr.write;
   process.stderr.write = () => true;
   try {
      assert.equal(writeHighlights(themes, failing).source, "auto");
   } finally {
      process.stderr.write = stderr;
   }
   assert.equal(writeHighlights(themes, null).items.length, 7);
});

test("model label", () => {
   assert.equal(modelLabel("claude-opus-5-5"), "Opus 5.5");
   assert.equal(modelLabel("claude-fable-5-2"), "Fable 5.2");
   assert.equal(modelLabel("qwen/qwen4-35b-a3b"), "qwen4-35b-a3b");
});

const clean = (html) => !/NaN|undefined|Infinity|\[object/.test(html);

test("HTML: five images in both languages, no empty values", () => {
   assert.deepEqual(SLIDE_NAMES, [
      "01-overview",
      "02-team",
      "03-health",
      "04-timeline",
      "05-inflight",
      "06-ai",
   ]);
   for (const lang of ["uz", "en"]) {
      const html = renderHtml(fixture(), { lang, themeLabels: ["epic"] });
      assert.equal(html.match(/<section data-name=/g).length, 5);
      assert.ok(clean(html), lang);
   }
   const en = renderHtml(fixture(), { lang: "en", themeLabels: ["epic"] });
   assert.ok(en.includes("Week in review"));
   assert.ok(en.includes("Dec 14–20, 2026"));
   assert.ok(en.includes("v2.8.0"));
   assert.ok(en.includes("epic closed"));
   assert.ok(en.includes("Sam — commit trailers only."));
   assert.ok(renderHtml(fixture(), { lang: "en" }).includes("contributors"));
});

test("HTML: titles from GitHub and the LLM are escaped", () => {
   const data = fixture();
   data.highlights.items[0].head = "<script>alert(1)</script>";
   data.repo = "acme/<b>shop";
   const html = renderHtml(data, { lang: "en" });
   assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
   assert.ok(!html.includes("<script>"));
   assert.ok(!html.includes("<b>shop"));
});

test("HTML: production-branch badge and the custom logo", () => {
   const data = fixture();
   data.release = { prod: "production", branch: "main", equal: false, at: "2026-12-19T15:30:00Z" };
   const html = renderHtml(data, { lang: "en", logoSvg: '<svg viewBox="0 0 1 1"></svg>' });
   assert.ok(html.includes("main ahead of production"));
   assert.ok(html.includes("last release: Dec 19"));
   assert.ok(html.includes('<svg viewBox="0 0 1 1"></svg>'));
});

test("HTML: chips with zero files are hidden", () => {
   const data = fixture();
   data.chips[0].count = 0;
   const html = renderHtml(data, { lang: "en" });
   assert.ok(!html.includes(">migrations<"));
   assert.ok(html.includes('style="--n:2"'));
});

test("HTML: no AI data — four images; trailers only — no token table", () => {
   const data = fixture();
   data.ai = { tokens: {} };
   let html = renderHtml(data, { lang: "en" });
   assert.equal(html.match(/<section data-name=/g).length, 5);
   assert.ok(!html.includes('class="models"'));
   assert.ok(html.includes("AI tools in commits"));
   for (const a of data.authors) {
      a.aiCommits = 0;
      a.models = {};
   }
   assert.deepEqual(slideNames(data), ["01-overview", "02-team", "03-health", "05-inflight"]);
   html = renderHtml(data, { lang: "en" });
   assert.equal(html.match(/<section data-name=/g).length, 4);
   assert.ok(html.includes(">4/4<"));
});

test("HTML: an empty week still renders", () => {
   const data = fixture();
   data.authors = [];
   data.areas = [];
   data.commitTypes = {};
   data.closedLabels = [];
   data.chips = [];
   data.themes = [];
   data.highlights = { source: "auto", items: [] };
   data.ai = { tokens: {} };
   data.release = null;
   data.days = data.days.map((d) => ({ ...d, commits: 0 }));
   for (const key of Object.keys(data.totals)) data.totals[key] = 0;
   for (const lang of ["uz", "en"]) assert.ok(clean(renderHtml(data, { lang })), lang);
});
