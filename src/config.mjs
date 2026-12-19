import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

// Settings: defaults, then `.recap.json` in the repo root, then CLI flags.

export const DEFAULTS = {
   /** Image language: `uz` or `en`. */
   lang: "uz",
   /** Period: `day`, `week`, `month` or `year`. */
   period: "week",
   /** Branch the week is read from; empty — the remote default branch. */
   ref: "",
   /** Week days are counted in this time zone. */
   tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
   /** Production branch. When set, the badge compares its tree with `ref`. Empty — latest GitHub release. */
   prod: "",
   /** Files that are not written by hand; their lines are reported apart. Regular expressions. */
   generated: [
      "(^|/)(pnpm-lock\\.yaml|package-lock\\.json|yarn\\.lock|bun\\.lockb?|go\\.sum|composer\\.lock|Gemfile\\.lock|poetry\\.lock|uv\\.lock)$",
      "\\.lock$",
      "(^|/)drizzle/meta/",
      "(^|/)__snapshots__/",
      "\\.gen\\.[cm]?[jt]sx?$",
      "(^|/)(dist|build|vendor)/",
   ],
   /** Authors left out of the team image (their work still counts in the totals). Regular expressions. */
   bots: ["^app/", "\\[bot\\]$", "^(dependabot|renovate|github-actions)\\b"],
   /** Issue labels that mark a theme (epic, spec, map): PRs under it form one line. */
   themeLabels: [],
   /** A body line such as `Map: [title](…/issues/123)` links an issue to its theme. Empty — off. */
   themeLinkPrefix: "",
   /** Label prefixes left out of «closed issues by label» (for example a kanban `stage:`). */
   ignoreLabelPrefixes: [],
   /** Added files counted in the bottom strip; `label` is a key in the locale or plain text. */
   chips: [
      {
         label: "migrations",
         pattern: "(^|/)(migrations?|drizzle)/[^/]+\\.(sql|[cm]?[jt]s|py|rb)$",
      },
      { label: "adrs", pattern: "(^|/)docs/(adr|decisions)/[^/]*\\d+[^/]*\\.md$" },
      { label: "tests", test: true },
   ],
   /** Extra folders whose Claude Code sessions count as this repo (worktrees elsewhere). */
   aiPaths: [],
   /** Delivery chain, e.g. `["dev", "beta", "main"]`; empty — `ref` and `prod`. */
   stages: [],
   /** Limits of the conclusion rules on the «how we work» image; see `INSIGHT_DEFAULTS`. */
   insights: {},
   /** SVG file with one `<path>` for the header logo; empty — the repo initial. */
   logo: "",
};

/** `file` — a settings file; default `.recap.json` in the repo root, used only when it exists. */
export const loadConfig = (root, overrides = {}, file = join(root, ".recap.json")) => {
   const fromFile = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
   const config = { ...DEFAULTS, ...fromFile };
   for (const [key, value] of Object.entries(overrides))
      if (value !== undefined && !(Array.isArray(value) && !value.length)) config[key] = value;
   return config;
};
