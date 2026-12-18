# repo-recap

A week of a GitHub repository as three shareable images: **overview**, **who did what**, and **AI usage**.
Portrait 1080×1350 (rendered at 2×), dark theme, sized for a phone screen and a team chat.

[O'zbekcha](README.uz.md)

| Overview | Who did what | AI |
| --- | --- | --- |
| ![Overview](examples/en/01-overview.png) | ![Who did what](examples/en/02-team.png) | ![AI](examples/en/03-ai.png) |

The images above are made from [fake data](examples/fixture.json).

## Quick start

Inside a clone of your repository:

```bash
npx --allow-git=all github:mradkhh/repo-recap
```

The images, `recap.json` and `recap.html` go to `.recap/<monday>/`. Add `.recap/` to `.gitignore`.

Needs:

- Node.js 22 or newer.
- `git`, and an `origin` remote on GitHub.
- The [GitHub CLI](https://cli.github.com/), logged in (`gh auth login`).
- Chrome, Chromium or Edge. Without one, run `npx playwright install chromium` once.
- Optional: [Claude Code](https://claude.com/claude-code) (`claude`) for the theme lines and the token numbers.

## What is on the images

**1 — Overview.** Merged PRs, commits, opened and closed issues, added and deleted lines, changed files. Then commit types (Conventional Commits), the most changed folders, commits per day, closed issues by label, and new migrations, ADRs and test files. A badge shows the latest release.

**2 — Who did what.** One card per author (up to three): PRs, commits, opened issues, lines, themes. Under it, one line per theme: a group of PRs that close the same issue, or the same parent issue. Claude Code writes the short text of each line from the PR titles (`claude -p`). Without it, the issue title is used.

**3 — AI.** Tokens per model from the local Claude Code sessions in this repo. Cache share, sessions and subagents. The cost at Anthropic API list prices. The share of commits that have an AI `Co-Authored-By` trailer, per author and per model. The image is left out when the week has no AI data.

## How the numbers are counted

- **Week** — Monday to today, or to Sunday for a past week, in your time zone (`--tz`).
- **Branch** — the remote default branch, or `--ref`. Only its first-parent history counts.
- **Lines** — the diff of the week, without generated files: lockfiles, snapshots, `dist/`, `*.gen.*`. Those are shown apart.
- **Authors** — by GitHub login of the PR author. A commit pushed without a PR joins the PR author with the same name. Bots are left out of the team image, but their work counts in the totals.
- **Release badge** — the latest GitHub release. With `--prod <branch>`, the badge instead compares the trees of the production branch and the branch you read. Equal trees mean everything is released, also after a squash merge.
- **Tokens** — from `~/.claude/projects/**/*.jsonl`. A session belongs to the repo when its folder is inside the repo's main checkout or in `aiPaths`. Every response counts once. Cloud sessions (claude.ai/code) are not on the disk, so they are not counted.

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
--from, --to <YYYY-MM-DD>   week range
--out <dir>                 output folder (default .recap/<from>/ in the repo root)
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
   "tz": "Europe/Berlin",
   "ref": "origin/dev",
   "prod": "main",
   "themeLabels": ["epic", "spec"],
   "themeLinkPrefix": "Parent:",
   "ignoreLabelPrefixes": ["stage"],
   "aiPaths": ["~/worktrees/shop"],
   "logo": "docs/logo.svg"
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

## Privacy

Everything runs on your machine. The recap reads git, the GitHub API through `gh`, and your local Claude Code transcripts. Only aggregate numbers are kept from the transcripts. With `claude -p`, the PR and issue titles of the week go to Claude to write the theme lines; use `--no-llm` to skip that.

## Development

```bash
npm install
npm test
npm run lint
npm run demo   # renders examples/ from the fixture
```

## License

[MIT](LICENSE)
