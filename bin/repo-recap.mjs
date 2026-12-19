#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { readClaudeUsage } from "../src/ai.mjs";
import { collect } from "../src/collect.mjs";
import { loadConfig } from "../src/config.mjs";
import { createGit, defaultRef, gh, gitEnv, repoFromRemote } from "../src/git.mjs";
import { linesPerAuthor, writeHighlights } from "../src/highlights.mjs";
import { LOCALES, locale } from "../src/i18n.mjs";
import { localDate, PERIODS, periodRange, periodSlug } from "../src/period.mjs";
import { renderHtml, SLIDE_SIZE, slideNames } from "../src/render.mjs";

const require = createRequire(import.meta.url);
const { version } = require("../package.json");

const HELP = `repo-recap ${version} — a day, week, month or year of a GitHub repo as 1080×1350 PNG images

Usage: run inside a git clone with a GitHub "origin" remote and a logged-in gh CLI.

  repo-recap                          this week, Monday → today
  repo-recap --from 2026-12-14        another week (--to defaults to its Sunday)
  repo-recap --period day             today
  repo-recap --period month           this month, 1st → today
  repo-recap --period year --from 2025-01-01   a whole past year
  repo-recap --data .recap/2026-12-14/recap.json   redraw without network
  repo-recap --ai-export me.json      only this machine's AI tokens, for a teammate
  repo-recap --ai teammate.json       add a teammate's token export

Options:
  --period <${PERIODS.join("|")}>  recap period (default week)
  --from, --to <YYYY-MM-DD>   start and end; month and year start on the 1st of the month or year of --from
  --out <dir>                 output folder (default .recap/<monday>/, .recap/month-2026-12/, … in the repo root)
  --data <recap.json>         render saved data, skip git and GitHub
  --ref <remote/branch>       branch to read (default the remote default branch)
  --config <file.json>       settings file (default .recap.json in the repo root)
  --lang <${Object.keys(LOCALES).join("|")}>               image language (default uz)
  --tz <IANA zone>            time zone of the week days (default the system zone)
  --prod <branch>             production branch: the badge compares its tree with --ref
  --logo <file.svg>           header logo (default the repo initial)
  --no-fetch                  skip git fetch
  --no-llm                    theme lines from titles, without claude -p
  --ai <file.json>            teammate token export (repeatable)
  --ai-export <file.json>     write this machine's token usage and stop
  --ai-path <dir>             extra folder whose Claude Code sessions belong to this repo (repeatable)
  --scale <n>                 pixel ratio of the PNGs (default 2 → 2160×2700)
  --chromium <path>           Chrome or Chromium executable
  -h, --help, -v, --version

Settings can live in .recap.json in the repo root; see the README.
`;

const { values: args } = parseArgs({
   options: {
      period: { type: "string" },
      from: { type: "string" },
      to: { type: "string" },
      out: { type: "string" },
      data: { type: "string" },
      ref: { type: "string" },
      config: { type: "string" },
      lang: { type: "string" },
      tz: { type: "string" },
      prod: { type: "string" },
      logo: { type: "string" },
      "no-fetch": { type: "boolean", default: false },
      "no-llm": { type: "boolean", default: false },
      ai: { type: "string", multiple: true, default: [] },
      "ai-export": { type: "string" },
      "ai-path": { type: "string", multiple: true, default: [] },
      scale: { type: "string", default: "2" },
      chromium: { type: "string" },
      help: { type: "boolean", short: "h", default: false },
      version: { type: "boolean", short: "v", default: false },
   },
});

const fail = (message) => {
   process.stderr.write(`repo-recap: ${message}\n`);
   process.exit(1);
};
const log = (message) => process.stderr.write(`${message}\n`);

if (args.help) {
   process.stdout.write(HELP);
   process.exit(0);
}
if (args.version) {
   process.stdout.write(`${version}\n`);
   process.exit(0);
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
for (const key of ["from", "to"])
   if (args[key] && !DATE.test(args[key])) fail(`--${key} must be YYYY-MM-DD`);

const expandHome = (path) => (path.startsWith("~/") ? join(homedir(), path.slice(2)) : path);

const topLevel = () => {
   try {
      return execFileSync("git", ["rev-parse", "--show-toplevel"], {
         env: gitEnv(),
         encoding: "utf8",
         stdio: ["ignore", "pipe", "ignore"],
      }).trim();
   } catch {
      return null;
   }
};

const root = topLevel();
if (!root && !args.data) fail("not inside a git repository (or pass --data <recap.json>)");

if (args.config && !existsSync(args.config)) fail(`config not found: ${args.config}`);
const config = loadConfig(
   root ?? process.cwd(),
   {
      lang: args.lang,
      period: args.period,
      ref: args.ref,
      tz: args.tz,
      prod: args.prod,
      logo: args.logo,
   },
   args.config ? resolve(args.config) : undefined,
);
if (!LOCALES[config.lang])
   fail(`unknown --lang "${config.lang}": use ${Object.keys(LOCALES).join(" or ")}`);
if (!PERIODS.includes(config.period))
   fail(`unknown --period "${config.period}": use ${PERIODS.join(", ")}`);

const range = () => {
   try {
      return periodRange({
         period: config.period,
         today: localDate(new Date().toISOString(), config.tz),
         from: args.from,
         to: args.to,
      });
   } catch (error) {
      fail(error.message);
   }
};

// --- AI usage of this machine ----------------------------------------------------------------

// Sessions belong to the repo by the `cwd` of each transcript line: the main checkout (its
// worktrees are inside or next to it) plus the folders from the config and flags
const repoPrefixes = (git) => {
   const main = dirname(git.run("rev-parse", "--path-format=absolute", "--git-common-dir"));
   return [main, ...config.aiPaths, ...args["ai-path"]].map(expandHome);
};

const machineUsage = async (git, week) => {
   const dir = join(process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude"), "projects");
   if (!existsSync(dir)) return null;
   const login = gh(["api", "user"], root).login;
   log(`Claude Code tokens (${login})…`);
   const usage = await readClaudeUsage({
      dir,
      from: week.from,
      to: week.to,
      tz: config.tz,
      prefixes: repoPrefixes(git),
   });
   return {
      login,
      period: week.period,
      from: week.from,
      to: week.to,
      source: "claude-code",
      ...usage,
   };
};

if (args["ai-export"]) {
   const usage = await machineUsage(createGit(root), range());
   if (!usage) fail("no Claude Code sessions on this machine (~/.claude/projects)");
   writeFileSync(resolve(args["ai-export"]), `${JSON.stringify(usage, null, 2)}\n`);
   process.stdout.write(`${resolve(args["ai-export"])}\n`);
   process.exit(0);
}

// --- Theme lines: Claude Code CLI in headless mode -------------------------------------------

const hasClaude = () => {
   try {
      execFileSync("claude", ["--version"], { stdio: "ignore", timeout: 20_000 });
      return true;
   } catch {
      return false;
   }
};

// No model is named: the CLI default runs. The cwd is outside the repo, so no project
// instructions are loaded into the prompt
const askClaude = (prompt) =>
   execFileSync("claude", ["-p", prompt, "--output-format", "text"], {
      cwd: tmpdir(),
      encoding: "utf8",
      timeout: 300_000,
      maxBuffer: 10_000_000,
      stdio: ["ignore", "pipe", "pipe"],
   });

// --- Data ------------------------------------------------------------------------------------

const loadData = async () => {
   if (args.data) return JSON.parse(readFileSync(args.data, "utf8"));
   const git = createGit(root);
   if (!args["no-fetch"]) {
      log("git fetch origin…");
      execFileSync("git", ["fetch", "origin", "--tags", "--quiet"], {
         cwd: root,
         env: gitEnv(),
         stdio: "inherit",
      });
   }
   const ref = config.ref || defaultRef(git);
   const week = range();
   log(
      `${week.period[0].toUpperCase()}${week.period.slice(1)}: ${week.from} → ${week.to} (${ref})`,
   );
   const data = collect({
      git,
      gh: (ghArgs) => gh(ghArgs, root),
      repo: repoFromRemote(git),
      config: { ...config, ref },
      range: week,
   });
   const tokens = {};
   const own = await machineUsage(git, week);
   if (own?.sessions) tokens[own.login] = own;
   for (const file of args.ai) {
      const usage = JSON.parse(readFileSync(file, "utf8"));
      if (usage.from !== week.from || usage.to !== week.to)
         log(`${file}: another period (${usage.from} → ${usage.to}) — added anyway`);
      tokens[usage.login] = usage;
   }
   data.ai = { tokens };
   const useLlm = !args["no-llm"] && hasClaude();
   if (useLlm) log("Theme lines: claude -p…");
   data.highlights = writeHighlights(
      data.themes,
      useLlm ? askClaude : null,
      locale(config.lang).llmLanguage,
      linesPerAuthor(Math.min(3, data.authors.length)),
      week.period,
   );
   return data;
};

// Outfit, embedded as base64: a file:// page has no font loading limits then
const loadFonts = () => {
   try {
      const dir = join(dirname(require.resolve("@fontsource/outfit/package.json")), "files");
      return Object.fromEntries(
         [400, 500, 600, 700].map((weight) => [
            weight,
            readFileSync(join(dir, `outfit-latin-${weight}-normal.woff2`)).toString("base64"),
         ]),
      );
   } catch {
      log("Outfit font not found — the system font is used");
      return {};
   }
};

const loadLogo = () => {
   if (!config.logo) return null;
   const file = resolve(root ?? process.cwd(), expandHome(config.logo));
   if (!existsSync(file)) fail(`logo not found: ${file}`);
   return readFileSync(file, "utf8")
      .replace(/<\?xml[^>]*>/, "")
      .replace(/<!DOCTYPE[^>]*>/i, "")
      .trim();
};

// playwright-core ships no browser: a downloaded Playwright Chromium, then installed Chrome
const launchBrowser = async () => {
   const { chromium } = require("playwright-core");
   const tries = [
      args.chromium || process.env.REPO_RECAP_CHROMIUM
         ? { executablePath: args.chromium || process.env.REPO_RECAP_CHROMIUM }
         : null,
      {},
      { channel: "chrome" },
      { channel: "msedge" },
   ].filter(Boolean);
   for (const options of tries) {
      try {
         return await chromium.launch(options);
      } catch {
         // next option
      }
   }
   fail(
      "no Chromium found. Run `npx playwright install chromium`, install Chrome, or pass --chromium <path>",
   );
};

const isIgnored = (dir) => {
   try {
      execFileSync("git", ["check-ignore", "-q", dir], { cwd: root, env: gitEnv() });
      return true;
   } catch {
      return false;
   }
};

// --- Render ----------------------------------------------------------------------------------

const data = await loadData();
const out = resolve(args.out ?? join(root ?? process.cwd(), ".recap", periodSlug(data)));
mkdirSync(out, { recursive: true });
if (!args.data) {
   writeFileSync(join(out, "recap.json"), `${JSON.stringify(data, null, 2)}\n`);
   if (!args.out && !isIgnored(out)) log("Tip: add .recap/ to .gitignore");
}
const htmlPath = join(out, "recap.html");
writeFileSync(
   htmlPath,
   renderHtml(data, {
      fonts: loadFonts(),
      logoSvg: loadLogo(),
      lang: config.lang,
      themeLabels: config.themeLabels,
      insights: config.insights,
   }),
);

const browser = await launchBrowser();
try {
   const page = await browser.newPage({
      viewport: SLIDE_SIZE,
      deviceScaleFactor: Number(args.scale),
   });
   await page.goto(`file://${htmlPath}`);
   await page.evaluate(() => document.fonts.ready);
   // The image size is fixed: a busy week must not lose its bottom rows silently
   const overflowing = await page.$$eval("section.slide", (slides) =>
      slides
         .filter((s) => s.scrollHeight > s.clientHeight + 1)
         .map((s) => `${s.dataset.name} (+${s.scrollHeight - s.clientHeight} px)`),
   );
   if (overflowing.length) {
      log(`Does not fit: ${overflowing.join(", ")} — check recap.html`);
      process.exitCode = 1;
   }
   for (const name of slideNames(data)) {
      const file = join(out, `${name}.png`);
      await page.locator(`section[data-name="${name}"]`).screenshot({ path: file });
      process.stdout.write(`${file}\n`);
   }
} finally {
   await browser.close();
}
