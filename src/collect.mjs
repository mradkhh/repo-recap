// The period's data from git history and GitHub as one plain JSON object. Read-only.
// Drawing is in `render.mjs`, the CLI in `bin/repo-recap.mjs`.

import { collectInFlight, stageNames } from "./inflight.mjs";
import { activityGrid, busiestDay, longestStreak, prSizes, prSpeed } from "./metrics.mjs";
import {
   addDays,
   bucketKeys,
   bucketOf,
   localDate,
   localParts,
   searchWindows,
   timelineRanges,
} from "./period.mjs";

export { addDays, localDate, weekRange } from "./period.mjs";

/** Git's empty tree: the base of a range that starts with the root commit. */
export const EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";

export const anyMatch = (patterns) => {
   const list = patterns.map((p) => new RegExp(p));
   return (file) => list.some((pattern) => pattern.test(file));
};

/** Area: `apps/<x>` and `packages/<x>` (monorepos) apart, else the top folder; root files — `root`. */
export const areaOf = (file) => {
   const parts = file.split("/");
   if (["apps", "packages", "services", "libs", "crates"].includes(parts[0]) && parts.length > 2)
      return `${parts[0]}/${parts[1]}`;
   return parts.length > 1 ? parts[0] : "root";
};

const TEST_FILE =
   /(\.(test|spec)\.[cm]?[jt]sx?|_test\.(go|py|rs)|(^|\/)test_[^/]+\.py|_spec\.rb|(^|[/-])test\.mjs)$/;
export const isTestFile = (file) => TEST_FILE.test(file);

const TYPES = {
   feat: "feat",
   fix: "fix",
   test: "test",
   refactor: "refactor",
   perf: "refactor",
   docs: "docs",
   chore: "chore",
   build: "chore",
   ci: "chore",
   style: "chore",
};
/** Conventional Commits type of a subject; anything else — `other`. */
export const commitType = (subject) => {
   const match = subject.match(/^([a-z]+)(\([^)]*\))?!?:/);
   return (match && TYPES[match[1]]) || "other";
};

// An AI co-author in a `Co-Authored-By` trailer: a provider noreply address or a known tool name
const AI_EMAIL = /noreply@(anthropic\.com|google\.com|openai\.com)/i;
const AI_NAME = /claude|codex|gpt|gemini|antigravity|copilot|cursor|devin|aider/i;
/** `%(trailers:key=Co-Authored-By,valueonly,separator=%x1f)` → AI names. */
export const aiModels = (trailers) =>
   trailers
      .split("\x1f")
      .map((value) => value.trim())
      .filter((value) => AI_EMAIL.test(value) || AI_NAME.test(value.split("<")[0]))
      .map((value) => value.split("<")[0].trim());

/** `git diff --numstat --no-renames` rows; binary files come as `-` and count as 0. */
export const parseNumstat = (lines) =>
   lines.map((line) => {
      const [added, deleted, ...rest] = line.split("\t");
      return {
         file: rest.join("\t"),
         added: added === "-" ? 0 : Number(added),
         deleted: deleted === "-" ? 0 : Number(deleted),
      };
   });

/** Hand-written lines, and generated added lines apart. */
export const sumLines = (rows, isGenerated) => {
   const total = { added: 0, deleted: 0, files: 0, generatedAdded: 0 };
   for (const row of rows) {
      if (isGenerated(row.file)) {
         total.generatedAdded += row.added;
         continue;
      }
      total.added += row.added;
      total.deleted += row.deleted;
      total.files += 1;
   }
   return total;
};

/** Lines per area: the `limit` largest, the rest in `other`. */
export const byArea = (rows, isGenerated, limit = 7) => {
   const group = (keyOf) => {
      const map = new Map();
      for (const row of rows) {
         if (isGenerated(row.file)) continue;
         const area = keyOf(row.file);
         const item = map.get(area) ?? { area, added: 0, deleted: 0 };
         item.added += row.added;
         item.deleted += row.deleted;
         map.set(area, item);
      }
      return [...map.values()]
         .filter((a) => a.added + a.deleted > 0)
         .sort((a, b) => b.added + b.deleted - (a.added + a.deleted));
   };
   const size = (a) => a.added + a.deleted;
   let sorted = group(areaOf);
   // One folder with most of the lines (`src/` of a single app) says little: split it one level deeper
   const top = sorted[0];
   const total = sorted.reduce((sum, a) => sum + size(a), 0);
   if (top && top.area !== "root" && size(top) > total * 0.6)
      sorted = group((file) => {
         const area = areaOf(file);
         if (area !== top.area) return area;
         const next = file.slice(area.length + 1).split("/");
         return next.length > 1 ? `${area}/${next[0]}` : area;
      });
   if (sorted.length <= limit) return sorted;
   const rest = sorted.slice(limit - 1);
   return [
      ...sorted.slice(0, limit - 1),
      {
         area: "other",
         count: rest.length,
         added: rest.reduce((s, a) => s + a.added, 0),
         deleted: rest.reduce((s, a) => s + a.deleted, 0),
      },
   ];
};

/**
 * Splits the first-parent line of the branch into PRs: each PR's merge commit closes its segment
 * (squash — one commit, rebase — several, merge — one with a side branch). A commit outside every
 * segment was pushed directly.
 */
export const prSegments = (firstParent, prs) => {
   const byOid = new Map(prs.map((pr) => [pr.mergeCommit, pr.number]));
   const segments = new Map();
   let start = null;
   for (const { sha, parent } of firstParent) {
      start ??= parent;
      const number = byOid.get(sha);
      if (number === undefined) continue;
      segments.set(number, { base: start, head: sha });
      start = null;
   }
   return segments;
};

export const countByDay = (days, dates) => {
   const counts = Object.fromEntries(days.map((day) => [day, 0]));
   for (const date of dates) if (date in counts) counts[date] += 1;
   return counts;
};

/** Closed issues per label group (`area:web` → `area`), without the ignored prefixes. */
export const labelCounts = (issues, ignore = [], limit = 5) => {
   const counts = new Map();
   for (const issue of issues) {
      const groups = new Set(issue.labels.map((name) => name.split(":")[0]));
      for (const prefix of ignore) groups.delete(prefix);
      for (const group of groups) counts.set(group, (counts.get(group) ?? 0) + 1);
   }
   return [...counts.entries()]
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
      .slice(0, limit);
};

/** Issue numbers a PR points at: branch prefix `123-…`, `(#123)` in the title, closing keywords. */
export const linkedIssues = ({ number, title, headRefName, body }) => {
   const found = [];
   const prefix = headRefName?.match(/^(\d+)-/);
   if (prefix) found.push(Number(prefix[1]));
   for (const m of title.matchAll(/\(#(\d+)\)/g)) found.push(Number(m[1]));
   for (const m of (body ?? "").matchAll(/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+#(\d+)/gi))
      found.push(Number(m[1]));
   return [...new Set(found)].filter((n) => n !== number);
};

/** `<prefix> [title](…/issues/123)` or `<prefix> #123` in a body → 123. */
export const themeLink = (body, prefix) => {
   if (!prefix || !body) return null;
   const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
   const match = body.match(
      new RegExp(`^[\\s>*-]*${escaped}\\s*(?:\\[[^\\]]*\\]\\([^)]*/issues/(\\d+)\\)|#(\\d+))`, "m"),
   );
   return match ? Number(match[1] ?? match[2]) : null;
};

/**
 * Theme of a PR: among its issues the one with a theme label, else a ticket with a parent, else the
 * first; then up the parent chain to the top (ticket → spec → epic). `null` — the PR is its own theme.
 */
export const themeOf = (issues, themeLabels = []) => {
   let node =
      issues.find((i) => i.labels.some((l) => themeLabels.includes(l))) ??
      issues.find((i) => i.parent) ??
      issues[0];
   if (!node) return null;
   while (node.parent) node = node.parent;
   return { number: node.number, title: node.title, map: node.map ?? null };
};

const cleanTitle = (title) => title.replace(/\s*\(#\d+\)(\s*\([^)]*\))*\s*$/, "").trim();

/**
 * Groups by author + theme: by PR count, then by lines. Two or more themes of one author under the
 * same linked parent (`themeLinkPrefix`) become one line named after that parent.
 */
export const themeGroups = (prs) => {
   const themesOfMap = new Map();
   for (const pr of prs) {
      if (!pr.theme?.map) continue;
      const key = `${pr.author}#${pr.theme.map.number}`;
      themesOfMap.set(key, (themesOfMap.get(key) ?? new Set()).add(pr.theme.number));
   }
   const groups = new Map();
   for (const pr of prs) {
      const own = pr.theme ?? { number: pr.number, title: pr.title };
      const theme =
         own.map && themesOfMap.get(`${pr.author}#${own.map.number}`).size > 1 ? own.map : own;
      const key = `${pr.author}#${theme.number}`;
      const group = groups.get(key) ?? {
         author: pr.author,
         number: theme.number,
         title: cleanTitle(theme.title),
         prs: [],
         added: 0,
         deleted: 0,
      };
      group.prs.push({ number: pr.number, title: pr.title });
      group.added += pr.added ?? 0;
      group.deleted += pr.deleted ?? 0;
      groups.set(key, group);
   }
   return [...groups.values()].sort(
      (a, b) => b.prs.length - a.prs.length || b.added + b.deleted - (a.added + a.deleted),
   );
};

/** The files with the most changed lines, generated files left out. */
export const topFiles = (rows, isGenerated, limit = 6) =>
   rows
      .filter((row) => !isGenerated(row.file) && row.added + row.deleted > 0)
      .sort((a, b) => b.added + b.deleted - (a.added + a.deleted))
      .slice(0, limit)
      .map((row) => ({ file: row.file, added: row.added, deleted: row.deleted }));

/** `Merge branch 'claude/garage-band'` → `garage band`; another subject stays as it is. */
export const mergeTitle = (subject) => {
   const match = subject.match(
      /^Merge (?:remote-tracking )?(?:branch )?'?(?:refs\/heads\/)?([^'\s:]+)'?(?:\s+into\s+\S+)?(?::\s*(.+))?$/,
   );
   if (!match) return subject;
   if (match[2]) return match[2];
   return match[1].split("/").at(-1).replace(/[-_]+/g, " ");
};

const mostCommon = (list) => {
   const counts = new Map();
   for (const item of list) counts.set(item, (counts.get(item) ?? 0) + 1);
   return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
};

/** Added files per chip: count and the span of leading numbers (`0227–0239`). */
export const chipCounts = (files, chips) =>
   chips.map((chip) => {
      const pattern = chip.test ? TEST_FILE : new RegExp(chip.pattern);
      const matched = files.filter((f) => pattern.test(f));
      const numbers = matched
         .map(
            (f) =>
               f
                  .split("/")
                  .at(-1)
                  .match(/^(\d+)/)?.[1],
         )
         .filter(Boolean)
         .sort((a, b) => Number(a) - Number(b));
      const span =
         chip.test || !numbers.length
            ? ""
            : numbers.length > 1
              ? `${numbers[0]}–${numbers.at(-1)}`
              : numbers[0];
      return { label: chip.label, count: matched.length, span };
   });

/**
 * The period. `range` — `periodRange` result (`period` defaults to `week`). `git` — `createGit`, `gh` — args → JSON, `repo` — `{ owner, name }`,
 * `config` — `loadConfig` result (needs `ref`, `tz`, `generated`, `themeLabels`, …).
 */
export const collect = ({ git, gh, repo, config, range, now }) => {
   const { ref, tz } = config;
   const { from, to, days } = range;
   const period = range.period ?? "week";
   const isGenerated = anyMatch(config.generated);
   const isBot = anyMatch(config.bots ?? []);
   const inRange = (iso) => {
      const day = localDate(iso, tz);
      return day >= from && day <= to;
   };
   const slug = `${repo.owner}/${repo.name}`;
   // GitHub search works in UTC and returns at most 1000 results: ask one day wider, month by
   // month, then filter by local day and drop duplicates
   const windows = searchWindows(from, to);
   const searchAll = (args, qualifier) => {
      const seen = new Map();
      for (const window of windows)
         for (const item of gh([...args, "--search", `${qualifier}:${window}`]))
            seen.set(item.number, item);
      return [...seen.values()];
   };

   // --- Git: first-parent commits of the range → base..head
   const firstParent = git
      .lines(
         "log",
         "--first-parent",
         "--reverse",
         `--since=${addDays(from, -2)}`,
         "--format=%H%x09%P%x09%cI%x09%an%x09%s",
         ref,
      )
      .map((line) => {
         const [sha, parents, date, author, ...subject] = line.split("\t");
         const list = parents.split(" ");
         return {
            sha,
            // The root commit has no parent: diff it against the empty tree
            parent: list[0] || EMPTY_TREE,
            merge: list.length > 1,
            date,
            author,
            subject: subject.join(" "),
         };
      })
      .filter((c) => inRange(c.date));
   const head = firstParent.at(-1)?.sha ?? git.run("rev-parse", ref);
   const base = firstParent[0]?.parent ?? head;
   // `a..b`; from the empty tree — everything reachable from `b`
   const span = (a, b) => (a === EMPTY_TREE ? b : `${a}..${b}`);

   const numstat = (a, b) =>
      a === b ? [] : parseNumstat(git.lines("diff", "--numstat", "--no-renames", a, b));
   const diffRows = numstat(base, head);
   const lines = sumLines(diffRows, isGenerated);
   // Commit: date, subject, author name and AI trailers (`%x1f`-separated)
   const readLog = (span) =>
      git
         .lines(
            "log",
            "--no-merges",
            "--format=%H%x09%cI%x09%an%x09%s%x09%(trailers:key=Co-Authored-By,valueonly,separator=%x1f)",
            span,
         )
         .map((line) => {
            const [sha, date, author, subject, trailers = ""] = line.split("\t");
            return { sha, date, author, subject, models: aiModels(trailers) };
         })
         .filter((c) => inRange(c.date));
   const rangeCommits = base === head ? [] : readLog(span(base, head));
   const addedFiles =
      base === head ? [] : git.lines("diff", "--name-only", "--diff-filter=A", base, head);

   // --- GitHub: PRs merged into `ref`
   const branch = ref.replace(/^[^/]+\//, "");
   const merged = searchAll(
      [
         "pr",
         "list",
         "--repo",
         slug,
         "--state",
         "merged",
         "--limit",
         "1000",
         "--json",
         "number,title,createdAt,mergedAt,author,baseRefName,mergeCommit,headRefName,body,additions,deletions,reviews",
      ],
      "merged",
   ).filter((pr) => inRange(pr.mergedAt));
   const prs = merged
      .filter((pr) => pr.baseRefName === branch)
      .map((pr) => ({
         number: pr.number,
         title: cleanTitle(pr.title),
         author: pr.author?.login ?? "?",
         authorName: pr.author?.name || pr.author?.login || "?",
         createdAt: pr.createdAt,
         mergedAt: pr.mergedAt,
         mergeCommit: pr.mergeCommit?.oid,
         ghLines: (pr.additions ?? 0) + (pr.deletions ?? 0),
         // Reviews by someone other than the author; comments-only reviews count too
         reviews: (pr.reviews ?? []).filter((r) => r.author?.login !== pr.author?.login).length,
         reviewers: new Set(
            (pr.reviews ?? [])
               .map((r) => r.author?.login)
               .filter((login) => login && login !== pr.author?.login),
         ).size,
         issues: linkedIssues(pr),
      }));
   const segments = prSegments(firstParent, prs);
   const inPrs = new Set();
   for (const pr of prs) {
      const segment = segments.get(pr.number);
      if (!segment) {
         Object.assign(pr, { added: null, deleted: null, commits: 0, aiCommits: 0, models: {} });
         continue;
      }
      const { added, deleted } = sumLines(numstat(segment.base, segment.head), isGenerated);
      // A merge PR brings older side-branch commits too: count only those in the range,
      // the same way as the total
      const commits = readLog(span(segment.base, segment.head));
      const models = {};
      for (const commit of commits) {
         inPrs.add(commit.sha);
         for (const model of commit.models) models[model] = (models[model] ?? 0) + 1;
      }
      Object.assign(pr, {
         added,
         deleted,
         commits: commits.length,
         aiCommits: commits.filter((c) => c.models.length).length,
         models,
      });
   }
   // --- Work without a PR: first-parent commits after the last PR of the range. A merge of a
   // local branch is one group; other commits are grouped per author and day
   const prHeads = new Set(prs.map((pr) => pr.mergeCommit).filter(Boolean));
   let outside = [];
   for (const c of firstParent) {
      outside.push(c);
      if (prHeads.has(c.sha)) outside = [];
   }
   const directGroups = new Map();
   for (const c of outside) {
      const day = localDate(c.date, tz);
      const { added, deleted } = sumLines(numstat(c.parent, c.sha), isGenerated);
      if (c.merge) {
         const side = readLog(`${c.parent}..${c.sha}`);
         if (!side.length) continue;
         directGroups.set(c.sha, {
            kind: "branch",
            author: mostCommon(side.map((x) => x.author)),
            date: day,
            title: mergeTitle(c.subject),
            commits: side.map((x) => x.subject),
            added,
            deleted,
         });
         continue;
      }
      const key = `${c.author}\t${day}`;
      const group = directGroups.get(key) ?? {
         kind: "day",
         author: c.author,
         date: day,
         title: c.subject,
         commits: [],
         added: 0,
         deleted: 0,
      };
      group.commits.push(c.subject);
      group.added += added;
      group.deleted += deleted;
      directGroups.set(key, group);
   }
   for (const pr of prs) delete pr.mergeCommit;

   // --- PR themes. GitHub links `Closes #N` only for PRs into the default branch, so the
   // closing references are added to the branch prefix, title and body keywords
   const graphql = (body) =>
      gh([
         "api",
         "graphql",
         "-f",
         `query=query { repository(owner: ${JSON.stringify(repo.owner)}, name: ${JSON.stringify(repo.name)}) { ${body} } }`,
      ]).data?.repository ?? {};
   const chunks = (items, size = 40) =>
      Array.from({ length: Math.ceil(items.length / size) }, (_, i) =>
         items.slice(i * size, i * size + size),
      );
   for (const chunk of chunks(prs)) {
      const found = graphql(
         chunk
            .map(
               (pr) =>
                  `p${pr.number}: pullRequest(number: ${pr.number}) { closingIssuesReferences(first: 20) { nodes { number } } }`,
            )
            .join(" "),
      );
      for (const pr of chunk)
         for (const node of found[`p${pr.number}`]?.closingIssuesReferences?.nodes ?? [])
            if (!pr.issues.includes(node.number)) pr.issues.push(node.number);
   }
   const labelsOf = (node) => (node?.labels?.nodes ?? []).map((l) => l.name);
   const issueFields = "number title labels(first: 20) { nodes { name } }";
   const withBody = config.themeLinkPrefix ? `${issueFields} body` : issueFields;
   const issues = new Map();
   const toIssue = (node) =>
      node && {
         number: node.number,
         title: node.title,
         labels: labelsOf(node),
         link: themeLink(node.body, config.themeLinkPrefix),
         parent: toIssue(node.parent) ?? null,
      };
   for (const chunk of chunks([...new Set(prs.flatMap((pr) => pr.issues))])) {
      const found = graphql(
         chunk
            .map(
               (n) =>
                  `i${n}: issue(number: ${n}) { ${withBody} parent { ${withBody} parent { ${issueFields} } } }`,
            )
            .join(" "),
      );
      for (const node of Object.values(found)) if (node) issues.set(node.number, toIssue(node));
   }
   // Optional body links (`themeLinkPrefix`) to a parent that is not a sub-issue parent
   const linkNumbers = new Set();
   const visit = (issue) => {
      if (!issue) return;
      if (issue.link) linkNumbers.add(issue.link);
      visit(issue.parent);
   };
   for (const issue of issues.values()) visit(issue);
   const linked = new Map();
   for (const chunk of chunks([...linkNumbers])) {
      const found = graphql(
         chunk.map((n) => `m${n}: issue(number: ${n}) { number title }`).join(" "),
      );
      for (const node of Object.values(found))
         if (node)
            linked.set(node.number, {
               number: node.number,
               title: node.title.replace(/^(wayfinder|epic|map):\s*/i, ""),
            });
   }
   const attach = (issue) => {
      if (!issue) return;
      issue.map = linked.get(issue.link) ?? null;
      attach(issue.parent);
   };
   for (const issue of issues.values()) attach(issue);
   for (const pr of prs) {
      pr.theme = themeOf(pr.issues.map((n) => issues.get(n)).filter(Boolean), config.themeLabels);
      delete pr.issues;
   }

   // --- Issues
   const opened = searchAll(
      [
         "issue",
         "list",
         "--repo",
         slug,
         "--state",
         "all",
         "--limit",
         "1000",
         "--json",
         "number,createdAt,author",
      ],
      "created",
   ).filter((issue) => inRange(issue.createdAt));
   const closed = searchAll(
      [
         "issue",
         "list",
         "--repo",
         slug,
         "--state",
         "closed",
         "--limit",
         "1000",
         "--json",
         "number,closedAt,stateReason,labels",
      ],
      "closed",
   )
      .filter((issue) => inRange(issue.closedAt))
      .map((issue) => ({ ...issue, labels: issue.labels.map((l) => l.name) }));
   const completed = closed.filter((i) => i.stateReason !== "NOT_PLANNED");

   // --- Authors by GitHub login (one person can have several git names). Commits pushed
   // without a PR are added under their git author name
   const authors = new Map();
   const author = (key, name) => {
      if (!authors.has(key))
         authors.set(key, {
            login: key,
            name,
            prs: 0,
            commits: 0,
            aiCommits: 0,
            added: 0,
            deleted: 0,
            issuesOpened: 0,
            models: {},
         });
      return authors.get(key);
   };
   for (const pr of prs) {
      const item = author(pr.author, pr.authorName);
      item.prs += 1;
      item.commits += pr.commits;
      item.aiCommits += pr.aiCommits;
      item.added += pr.added ?? 0;
      item.deleted += pr.deleted ?? 0;
      for (const [model, n] of Object.entries(pr.models))
         item.models[model] = (item.models[model] ?? 0) + n;
   }
   // A direct push joins the PR author with the same name or login, else stays under the git name
   const loginByName = new Map();
   for (const pr of prs) {
      loginByName.set(pr.authorName.toLowerCase(), pr.author);
      loginByName.set(pr.author.toLowerCase(), pr.author);
   }
   for (const commit of rangeCommits) {
      if (inPrs.has(commit.sha)) continue;
      const login = loginByName.get(commit.author.toLowerCase());
      const item = login ? author(login) : author(`git:${commit.author}`, commit.author);
      item.commits += 1;
      if (commit.models.length) item.aiCommits += 1;
      for (const model of commit.models) item.models[model] = (item.models[model] ?? 0) + 1;
   }
   const loginOf = (name) => loginByName.get(name.toLowerCase()) ?? `git:${name}`;
   for (const group of directGroups.values()) {
      const item = author(loginOf(group.author), group.author);
      item.added += group.added;
      item.deleted += group.deleted;
   }
   const commitThemes = [...directGroups.values()]
      .sort((a, b) => b.commits.length - a.commits.length || b.added - a.added)
      .map((group) => ({
         author: loginOf(group.author),
         number: null,
         kind: group.kind,
         date: group.date,
         title: group.title,
         prs: group.commits.map((title) => ({ number: null, title })),
         added: group.added,
         deleted: group.deleted,
      }));
   for (const issue of opened) {
      const item = authors.get(issue.author?.login);
      if (item) item.issuesOpened += 1;
   }

   const commitTypes = {};
   for (const c of rangeCommits) {
      const type = commitType(c.subject);
      commitTypes[type] = (commitTypes[type] ?? 0) + 1;
   }
   const commitsByDay = countByDay(
      days,
      rangeCommits.map((c) => localDate(c.date, tz)),
   );

   // --- Chart buckets and when the team works
   const moments = rangeCommits.map((c) => localParts(c.date, tz));
   const keys = bucketKeys(period, days);
   const bucketCounts = Object.fromEntries(keys.map((key) => [key, 0]));
   for (const moment of moments) {
      const key = bucketOf(period, moment);
      if (key in bucketCounts) bucketCounts[key] += 1;
   }

   // --- PR speed and size. Lines: the first-parent segment without generated files, else
   // GitHub's own count
   for (const pr of prs) pr.lines = pr.added === null ? pr.ghLines : pr.added + pr.deleted;
   const speed = prSpeed(prs);
   const sizes = prs.length ? prSizes(prs) : null;

   // --- New contributors: git names of the range that have no commit on `ref` before it
   const before = new Set(
      git
         .lines("log", "--format=%an", `--before=${from}T00:00:00`, ref)
         .map((name) => name.toLowerCase()),
   );
   const newNames = [...new Set(rangeCommits.map((c) => c.author))].filter(
      (name) => !before.has(name.toLowerCase()) && !isBot(loginOf(name).replace(/^git:/, "")),
   );
   const newContributors = before.size ? newNames : [];

   // --- Backlog: open issues at the end of the range. Search counts only, one request each;
   // a failure (rate limit, no issues) leaves it out
   const count = (query) => {
      try {
         return gh([
            "api",
            "-X",
            "GET",
            "search/issues",
            "-f",
            `q=repo:${slug} ${query}`,
            "-f",
            "per_page=1",
         ]).total_count;
      } catch {
         return undefined;
      }
   };
   let backlog = null;
   const createdBy = count(`is:issue created:<=${to}`);
   const closedBy = count(`is:issue closed:<=${to}`);
   if (Number.isFinite(createdBy) && Number.isFinite(closedBy) && createdBy > 0) {
      const end = Math.max(0, createdBy - closedBy);
      backlog = { start: Math.max(0, end - opened.length + closed.length), end };
   }

   // --- PRs open for more than 14 days, known only for a range that ends today
   let stalePrs = null;
   const today = localDate(now ?? new Date().toISOString(), tz);
   if (to === today) {
      const limit = Date.parse(now ?? new Date().toISOString()) - 14 * 86_400_000;
      stalePrs = gh([
         "pr",
         "list",
         "--repo",
         slug,
         "--state",
         "open",
         "--limit",
         "500",
         "--json",
         "number,createdAt,isDraft",
      ]).filter((pr) => !pr.isDraft && Date.parse(pr.createdAt) < limit).length;
   }

   // --- Quality signals
   const humanAuthors = [...authors.values()].filter((a) => !isBot(a.login.replace(/^git:/, "")));
   const topAuthor = humanAuthors.reduce((a, b) => (b.commits > (a?.commits ?? -1) ? b : a), null);
   const handRows = diffRows.filter((row) => !isGenerated(row.file));
   const quality = {
      fixCommits: commitTypes.fix ?? 0,
      reverts: rangeCommits.filter((c) => /^revert\b/i.test(c.subject)).length,
      testFiles: handRows.filter((row) => isTestFile(row.file)).length,
      codeFiles: handRows.filter((row) => !isTestFile(row.file)).length,
      topAuthor:
         topAuthor && humanAuthors.length > 1
            ? { name: topAuthor.name, commits: topAuthor.commits }
            : null,
      humanCommits: humanAuthors.reduce((s, a) => s + a.commits, 0),
      // A repo that never links PRs to issues gets no signal for it
      prsWithoutIssue: prs.some((pr) => pr.theme) ? prs.filter((pr) => !pr.theme).length : null,
   };

   // --- Timeline (month: weeks, year: months): numbers and the biggest themes of each row
   const timeline = timelineRanges(period, days).map((row) => {
      const inRow = (iso) => {
         const day = localDate(iso, tz);
         return day >= row.from && day <= row.to;
      };
      const rowPrs = prs.filter((pr) => inRow(pr.mergedAt));
      const groups = new Map();
      for (const pr of rowPrs) {
         const theme = pr.theme ?? { number: pr.number, title: pr.title };
         const group = groups.get(theme.number) ?? {
            title: cleanTitle(theme.title),
            prs: 0,
            lines: 0,
         };
         group.prs += 1;
         group.lines += pr.lines ?? 0;
         groups.set(theme.number, group);
      }
      const direct = [...directGroups.values()].filter(
         (g) => g.date >= row.from && g.date <= row.to,
      );
      const themes = groups.size
         ? [...groups.values()]
              .sort((a, b) => b.prs - a.prs || b.lines - a.lines)
              .map((g) => g.title)
         : direct.sort((a, b) => b.commits.length - a.commits.length).map((g) => g.title);
      return {
         ...row,
         commits: rangeCommits.filter((c) => inRow(c.date)).length,
         prs: rowPrs.length,
         lines:
            rowPrs.reduce((s, pr) => s + (pr.lines ?? 0), 0) +
            direct.reduce((s, g) => s + g.added + g.deleted, 0),
         themes: themes.slice(0, 2),
      };
   });

   // --- Release. A squash release never makes commit counts drop to zero, so the
   // production state is a tree comparison
   const tree = (name) => {
      try {
         return git.run("rev-parse", `${name}^{tree}`);
      } catch {
         return null;
      }
   };
   let release = null;
   if (config.prod) {
      const remote = ref.split("/")[0];
      const prodTree = tree(`${remote}/${config.prod}`);
      const last =
         gh([
            "pr",
            "list",
            "--repo",
            slug,
            "--base",
            config.prod,
            "--state",
            "merged",
            "--limit",
            "5",
            "--json",
            "number,title,mergedAt",
         ]).sort((a, b) => b.mergedAt.localeCompare(a.mergedAt))[0] ?? null;
      release = {
         prod: config.prod,
         branch,
         equal: prodTree !== null && prodTree === tree(ref),
         at: last?.mergedAt ?? null,
      };
   } else {
      const latest = gh([
         "release",
         "list",
         "--repo",
         slug,
         "--limit",
         "1",
         "--exclude-drafts",
         "--json",
         "tagName,publishedAt",
      ])[0];
      if (latest) release = { tag: latest.tagName, at: latest.publishedAt };
   }

   // --- Work not on the branch yet: only a period that ends today describes it
   const inFlight =
      to === today
         ? collectInFlight({
              git,
              gh,
              slug,
              remote: ref.split("/")[0],
              branch,
              stages: stageNames({ stages: config.stages ?? [], branch, prod: config.prod }),
              inRange,
              readCommits: (args) =>
                 git
                    .lines("log", "--no-merges", "--format=%H%x09%cI%x09%an%x09%s", ...args)
                    .map((line) => {
                       const [sha, date, author, ...subject] = line.split("\t");
                       return { sha, date, author, subject: subject.join(" ") };
                    })
                    .filter((c) => inRange(c.date)),
              lines: (a, b) => sumLines(numstat(a, b), isGenerated),
              loginOf,
              nameOf: (login) => authors.get(login)?.name,
              isBot,
              now: now ?? new Date().toISOString(),
           })
         : null;

   return {
      repo: slug,
      ref,
      tz,
      period,
      from,
      to,
      generatedAt: now ?? new Date().toISOString(),
      totals: {
         commits: rangeCommits.length,
         prs: prs.length,
         merges: [...directGroups.values()].filter((g) => g.kind === "branch").length,
         issuesOpened: opened.length,
         issuesClosed: closed.length,
         issuesNotPlanned: closed.length - completed.length,
         themesClosed: completed.filter((i) => i.labels.some((l) => config.themeLabels.includes(l)))
            .length,
         added: lines.added,
         deleted: lines.deleted,
         files: lines.files,
         generatedAdded: lines.generatedAdded,
      },
      days: days.map((day) => ({ date: day, commits: commitsByDay[day] })),
      areas: byArea(diffRows, isGenerated),
      topFiles: topFiles(diffRows, isGenerated),
      commitTypes,
      closedLabels: labelCounts(completed, config.ignoreLabelPrefixes),
      chips: chipCounts(addedFiles, config.chips),
      themes: [...themeGroups(prs), ...commitThemes].filter(
         (t) => !isBot(t.author.replace(/^git:/, "")),
      ),
      authors: [...authors.values()]
         .filter((a) => !isBot(a.login.replace(/^git:/, "")))
         .sort((a, b) => b.prs - a.prs || b.commits - a.commits),
      release,
      buckets: keys.map((key) => ({ key, commits: bucketCounts[key] })),
      health: {
         speed,
         sizes,
         activity: activityGrid(moments),
         busiest: busiestDay(days, commitsByDay),
         streak: longestStreak(days, commitsByDay),
         newContributors,
         backlog,
         stalePrs,
         quality,
      },
      timeline,
      inFlight,
   };
};
