# repo-recap

A day, week, month or year of a GitHub repository as shareable images: **overview**, **who did what**, **how we work**, a **timeline** (month and year), **in flight** (work not merged yet) and **AI usage**.
Portrait 1080×1350 (rendered at 2×), dark theme, sized for a phone screen and a team chat.

[O'zbekcha](README.uz.md)

| Overview | Who did what | How we work |
| --- | --- | --- |
| ![Overview](examples/en/01-overview.png) | ![Who did what](examples/en/02-team.png) | ![How we work](examples/en/03-health.png) |

| In flight | Year timeline | AI |
| --- | --- | --- |
| ![In flight](examples/en/05-inflight.png) | ![Year timeline](examples/en/year/04-timeline.png) | ![AI](examples/en/06-ai.png) |

The images above are made from fake data: [a week](examples/fixture.json), [a year](examples/fixture-year.json).

## Quick start

Inside a clone of your repository:

```bash
npx --allow-git=all github:mradkhh/repo-recap
```

Other periods:

```bash
npx --allow-git=all github:mradkhh/repo-recap --period day                      # today
npx --allow-git=all github:mradkhh/repo-recap --period month                    # this month, from the 1st
npx --allow-git=all github:mradkhh/repo-recap --period year --from 2025-01-01   # last year
```

The images, `recap.json` and `recap.html` go to a folder: a week — `.recap/<monday>/`, a day — `.recap/day-2026-12-19/`, a month — `.recap/month-2026-12/`, a year — `.recap/year-2026/`. Add `.recap/` to `.gitignore`.

Needs:

- Node.js 22 or newer.
- `git`, and an `origin` remote on GitHub.
- The [GitHub CLI](https://cli.github.com/), logged in (`gh auth login`).
- Chrome, Chromium or Edge. Without one, run `npx playwright install chromium` once.
- Optional: [Claude Code](https://claude.com/claude-code) (`claude`) for the theme lines and the token numbers.

## What is on the images

**1 — Overview.** Merged PRs, commits, opened and closed issues, added and deleted lines, changed files. Then commit types (Conventional Commits), the most changed folders, commits per day, closed issues by label, and new migrations, ADRs and test files. A badge shows the latest release.

**2 — Who did what.** One card per author (up to three): PRs, commits, opened issues, lines, themes. Under it, one line per theme: a group of PRs that close the same issue, or the same parent issue. Claude Code writes the short text of each line from the PR titles (`claude -p`). Without it, the issue title is used.

**3 — How we work.** PR median time (opened → merged, with p90), the share merged without another person's review, open issues at the end of the period (backlog) and new contributors. A heat map of weekday × hour (hourly columns for a day). PR size (S / M / L / XL) and records: busiest day, longest streak, biggest and slowest PR. At the bottom, **conclusions**: what works (✓) and what needs attention (!). They come from fixed rules, no LLM — see the table below.

**4 — Timeline** (month and year only). One row per week of a month or per month of a year: commits, PRs and the 1–2 biggest themes of that row. On top: the busiest week or month, the longest streak and the busiest day.

**5 — In flight** (only when the period ends today). Work that is not on the branch yet:
- **Delivery** — the chain from `stages` (e.g. `dev → beta → main`): when each branch last changed, and what waits for the next one. Equal trees count as in sync, also after a squash release.
- **Open PRs** into the branch, drafts too: lines, age, commits made in the period. The busiest ones are listed.
- **Branches without a PR** that changed in the period (a branch with a merged or closed PR is left out).
- **Who works on what** — commits per person in the period (each commit once) and their open PRs.

These numbers stay apart: the other images count only merged work.

**6 — AI.** Tokens per model from the local Claude Code sessions in this repo. Cache share, sessions and subagents. The cost at Anthropic API list prices. The share of commits that have an AI `Co-Authored-By` trailer, per author and per model. The image is left out when the period has no AI data.

## How the numbers are counted

- **Period** (`--period`) — `week` (default): Monday to today, or to Sunday for a past week. `day`: one day. `month` and `year`: from the 1st of the month or year of `--from` to its end or today. `--to` always wins. Days are in your time zone (`--tz`).
- **Long periods** — GitHub returns at most 1000 results per search, so a period longer than a month is asked month by month.
- **Branch** — the remote default branch, or `--ref`. Only its first-parent history counts.
- **Lines** — the diff of the period, without generated files: lockfiles, snapshots, `dist/`, `*.gen.*`. Those are shown apart.
- **Authors** — by GitHub login of the PR author. A commit pushed without a PR joins the PR author with the same name. Bots are left out of the team image, but their work counts in the totals.
- **Release badge** — the latest GitHub release. With `--prod <branch>`, the badge instead compares the trees of the production branch and the branch you read. Equal trees mean everything is released, also after a squash merge.
- **Tokens** — from `~/.claude/projects/**/*.jsonl`. A session belongs to the repo when its folder is inside the repo's main checkout or in `aiPaths`. Every response counts once. Cloud sessions (claude.ai/code) are not on the disk, so they are not counted.

## Conclusion rules

| Conclusion | When |
| --- | --- |
| ! PRs merge slowly | PR median > `slowPrHours` (48) |
| ✓ PRs merge fast | PR median < `fastPrHours` (24) |
| ! Unreviewed merges | > `noReviewShare` (50%) of PRs without another person's review |
| ! Huge PRs | > `xlShare` (20%) of PRs with 1000+ lines |
| ! Reverts | at least one `Revert …` commit |
| ! Many fixes | > `fixShare` (40%) of commits are `fix` |
| ! / ✓ Tests | changed test files per changed code file < `lowTestRatio` (0.2) or > `goodTestRatio` (0.5) |
| ! Knowledge with one person | one person > `busFactorShare` (70%) of commits, 2+ people |
| ! Overtime | > `overtimeShare` (25%) of commits at night (22–06) or on weekends |
| ! / ✓ Backlog | open issues grew or shrank over the period |
| ! Stale PRs | PRs open for 14+ days (only when the period ends today) |
| ! Waiting stage | a change has waited for the next stage (beta, main) more than `stageWaitDays` (3) days |
| ! Huge open PR | an open PR with more than `bigOpenPrLines` (5000) lines, open more than `staleDays` (14) days |
| ✓ Streak, new people, cleanup | 5+ days in a row with commits; new contributors; more lines deleted than added |

PR rules need `minPrs` (3) PRs, commit rules `minCommits` (10) commits. The image shows at most `max` (5) lines: warnings first, at least one good line kept.

## Team tokens

Each teammate exports the token numbers of their own machine:

```bash
npx --allow-git=all github:mradkhh/repo-recap --ai-export mira.json
```

The file holds only totals per model, sessions and subagents. It has no prompts, code or file names. The person who makes the recap adds the files:

```bash
npx --allow-git=all github:mradkhh/repo-recap --ai mira.json --ai leo.json
```

For a teammate without an export, the AI image shows only the commit trailers.

## Options

```text
--period <day|week|month|year>   period (default week)
--from, --to <YYYY-MM-DD>   start and end; month and year start on the 1st
--out <dir>                 output folder (default .recap/<monday>/, .recap/month-2026-12/, … in the repo root)
--data <recap.json>         render saved data again, no git or network
--config <file.json>        settings file (default .recap.json in the repo root)
--ref <remote/branch>       branch to read (default the remote default branch)
--lang <uz|en>              image language (default uz)
--tz <IANA zone>            time zone of the week days (default the system zone)
--prod <branch>             production branch for the release badge
--logo <file.svg>           header logo (default the repo initial)
--no-fetch                  skip git fetch
--no-llm                    theme lines from titles, without claude -p
--ai <file.json>            a teammate's token export (repeatable)
--ai-export <file.json>     write this machine's token usage and stop
--ai-path <dir>             another folder whose sessions belong to this repo (repeatable)
--scale <n>                 pixel ratio (default 2 → 2160×2700)
--chromium <path>           Chrome or Chromium executable
```

To change a line, edit `recap.json` and render it again with `--data`.

## Settings file

`.recap.json` in the repo root. Every key is optional; flags override the file.

```json
{
   "lang": "en",
   "period": "week",
   "tz": "Europe/Berlin",
   "ref": "origin/dev",
   "prod": "main",
   "stages": ["dev", "beta", "main"],
   "themeLabels": ["epic", "spec"],
   "themeLinkPrefix": "Parent:",
   "ignoreLabelPrefixes": ["stage"],
   "aiPaths": ["~/worktrees/shop"],
   "logo": "docs/logo.svg",
   "insights": { "slowPrHours": 72, "noReviewShare": 0.8 }
}
```

| Key | Meaning |
| --- | --- |
| `themeLabels` | Issue labels that mark a theme (epic, spec). The first one also names the 8th number on the overview, for example «epic closed». Without it, that number shows the contributor count. |
| `themeLinkPrefix` | A body line such as `Parent: #123` links an issue to a bigger theme. Two themes of one author under the same parent become one line. |
| `ignoreLabelPrefixes` | Label groups left out of «closed issues by label», for example a kanban `stage:*`. |
| `generated` | Regular expressions for generated files. |
| `bots` | Regular expressions for bot logins. |
| `chips` | The bottom strip: `{ "label": "migrations", "pattern": "…" }` counts added files that match. |
| `aiPaths` | More folders whose Claude Code sessions count for this repo. |
| `period` | `day`, `week`, `month` or `year`; `--period` overrides it. |
| `stages` | Delivery chain for the in-flight image, first the read branch. Empty — `ref` and `prod`. |
| `insights` | Limits of the conclusion rules (see the table above); any key can be left out. |

## Privacy

Everything runs on your machine. The recap reads git, the GitHub API through `gh`, and your local Claude Code transcripts. Only aggregate numbers are kept from the transcripts. With `claude -p`, the PR and issue titles of the period go to Claude to write the theme lines; use `--no-llm` to skip that.

## Development

```bash
npm install
npm test
npm run lint
node scripts/fixtures.mjs   # rebuilds the fake week and year data
npm run demo   # renders examples/ from it
```

## License

[MIT](LICENSE)
