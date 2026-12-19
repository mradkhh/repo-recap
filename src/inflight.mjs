// Work that is not on the branch yet: the delivery chain (dev → beta → main), open PRs and
// pushed branches without a PR. It describes the repo as it is now, so `collect` asks for it only
// when the period ends today. Read-only; every GitHub failure leaves its part out.

const DAY = 86_400_000;

/** Delivery chain: `stages` from the config, else the read branch and the production branch. */
export const stageNames = ({ stages = [], branch, prod = "" }) => {
   const list = stages.length ? stages : [branch, prod].filter(Boolean);
   return [...new Set(list)];
};

/** `fix: something (#12) (#14)` → `{ number: 14, title: "fix: something" }`. */
export const prOfSubject = (subject) => {
   const numbers = [...subject.matchAll(/\(#(\d+)\)/g)].map((m) => Number(m[1]));
   const title = subject.replace(/\s*\(#\d+\)(\s*\(#\d+\))*\s*$/, "").trim();
   return { number: numbers.at(-1) ?? null, title };
};

/** Changes of the earlier stage that the next one does not have yet, and the oldest one's date. */
export const waitingChanges = (commits) => {
   const items = commits.map((c) => ({ ...prOfSubject(c.subject), at: c.date }));
   const oldest = items.reduce((a, c) => (!a || c.at < a ? c.at : a), null);
   return { items, oldest };
};

/**
 * Remote branches worth showing: changed in the period, not a stage, not `HEAD`, not the head of
 * an open PR, and without a merged or closed PR (a squash merge leaves its commits «unmerged»).
 */
export const candidateBranches = (refs, { remote, stages, openHeads, doneHeads, inRange }) => {
   const skip = new Set([...stages, ...openHeads, ...doneHeads, "HEAD"]);
   return refs
      .filter((r) => r.name.startsWith(`${remote}/`))
      .map((r) => ({ ...r, branch: r.name.slice(remote.length + 1) }))
      .filter((r) => r.branch && !skip.has(r.branch) && inRange(r.date));
};

/**
 * Per person: commits of the period (each commit once, by its git author), and lines and PRs of the
 * work they own. `items` — open PRs and branches with `owner` (login) and `commits`.
 */
export const authorTotals = (items, { loginOf, isBot, nameOf = (login) => login }) => {
   const people = new Map();
   const person = (login) => {
      if (!people.has(login))
         people.set(login, {
            login,
            name: nameOf(login),
            commits: 0,
            added: 0,
            deleted: 0,
            prs: 0,
         });
      return people.get(login);
   };
   const seen = new Set();
   for (const item of items) {
      for (const c of item.commits) {
         if (seen.has(c.sha)) continue;
         seen.add(c.sha);
         person(loginOf(c.author)).commits += 1;
      }
      if (!item.commits.length && !item.number) continue;
      const owner = person(item.owner);
      owner.added += item.added ?? 0;
      owner.deleted += item.deleted ?? 0;
      if (item.number) owner.prs += 1;
   }
   return [...people.values()]
      .filter((p) => !isBot(p.login.replace(/^git:/, "")) && (p.commits || p.prs))
      .sort((a, b) => b.commits - a.commits || b.added + b.deleted - (a.added + a.deleted));
};

const mostCommon = (list) => {
   const counts = new Map();
   for (const item of list) counts.set(item, (counts.get(item) ?? 0) + 1);
   return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
};

/**
 * `git` — `createGit`; `gh` — args → JSON; `remote` — `origin`; `branch` — the read branch;
 * `readCommits(args)` — `git log` rows `{ sha, date, author, subject }` of the period;
 * `lines(a, b)` — `{ added, deleted }` without generated files; `loginOf(gitName)` — login.
 */
export const collectInFlight = ({
   git,
   gh,
   slug,
   remote,
   branch,
   stages,
   inRange,
   readCommits,
   lines,
   loginOf,
   nameOf,
   isBot,
   now,
}) => {
   const safe = (fn, fallback = null) => {
      try {
         return fn();
      } catch {
         return fallback;
      }
   };
   const nowMs = Date.parse(now);
   const ref = (name) => `${remote}/${name}`;
   const tree = (name) => safe(() => git.run("rev-parse", `${ref(name)}^{tree}`));

   // --- Delivery chain
   const lastPush = (name) => {
      const activity = safe(() =>
         gh(["api", `repos/${slug}/activity?ref=refs/heads/${name}&per_page=1`]),
      );
      const first = Array.isArray(activity) ? activity[0] : null;
      if (first?.timestamp) return { at: first.timestamp, kind: first.activity_type ?? "push" };
      const at = safe(() => git.run("log", "-1", "--format=%cI", ref(name)));
      return at ? { at, kind: "commit" } : null;
   };
   const existing = stages.filter((name) => tree(name));
   const chain = existing.map((name) => ({ name, last: lastPush(name) }));
   const gaps = [];
   for (let i = 0; i + 1 < existing.length; i += 1) {
      const [from, to] = [existing[i], existing[i + 1]];
      if (tree(from) === tree(to)) {
         gaps.push({ from, to, equal: true, items: [], oldest: null });
         continue;
      }
      const commits = safe(
         () =>
            git
               .lines(
                  "log",
                  "--first-parent",
                  "--format=%cI%x09%s",
                  "-200",
                  `${ref(to)}..${ref(from)}`,
               )
               .map((line) => {
                  const [date, ...subject] = line.split("\t");
                  return { date, subject: subject.join(" ") };
               }),
         [],
      );
      gaps.push({ from, to, equal: false, ...waitingChanges(commits) });
   }

   // --- Open PRs into the read branch
   const open =
      safe(() =>
         gh([
            "pr",
            "list",
            "--repo",
            slug,
            "--state",
            "open",
            "--base",
            branch,
            "--limit",
            "200",
            "--json",
            "number,title,author,isDraft,createdAt,updatedAt,headRefName,additions,deletions,isCrossRepository",
         ]),
      ) ?? [];
   const branchWork = (head) => {
      const tip = ref(head);
      if (!safe(() => git.run("rev-parse", "--verify", "--quiet", tip))) return null;
      const commits = safe(() => readCommits([tip, "--not", ref(branch)]), []);
      const base = safe(() => git.run("merge-base", ref(branch), tip));
      const { added, deleted } = base ? lines(base, tip) : { added: 0, deleted: 0 };
      const last = safe(() => git.run("log", "-1", "--format=%cI", tip));
      return { commits, added, deleted, lastCommitAt: last };
   };
   // Open PR authors teach the name → login map: their work may not be merged anywhere yet
   const names = new Map();
   const aliases = new Map();
   for (const pr of open) {
      const login = pr.author?.login;
      if (!login) continue;
      if (pr.author.name) names.set(login, pr.author.name);
      aliases.set(login.toLowerCase(), login);
      if (pr.author.name) aliases.set(pr.author.name.toLowerCase(), login);
   }
   const loginFor = (gitName) => aliases.get(gitName.toLowerCase()) ?? loginOf(gitName);
   const nameFor = (login) => names.get(login) ?? nameOf?.(login) ?? login.replace(/^git:/, "");
   const prs = open.map((pr) => {
      const work = pr.isCrossRepository ? null : branchWork(pr.headRefName);
      return {
         number: pr.number,
         title: prOfSubject(pr.title).title,
         owner: pr.author?.login ?? "?",
         draft: Boolean(pr.isDraft),
         createdAt: pr.createdAt,
         ageDays: Math.max(0, Math.floor((nowMs - Date.parse(pr.createdAt)) / DAY)),
         added: work?.added ?? pr.additions ?? 0,
         deleted: work?.deleted ?? pr.deletions ?? 0,
         commits: work?.commits ?? [],
         lastCommitAt: work?.lastCommitAt ?? pr.updatedAt,
      };
   });

   // --- Pushed branches without a PR
   const all =
      safe(() =>
         gh([
            "pr",
            "list",
            "--repo",
            slug,
            "--state",
            "all",
            "--limit",
            "1000",
            "--json",
            "headRefName,state",
         ]),
      ) ?? [];
   const refs = safe(
      () =>
         git
            .lines(
               "for-each-ref",
               `refs/remotes/${remote}`,
               "--format=%(refname:short)%09%(committerdate:iso-strict)",
            )
            .map((line) => {
               const [name, date] = line.split("\t");
               return { name, date };
            }),
      [],
   );
   const branches = candidateBranches(refs, {
      remote,
      stages,
      openHeads: open.map((pr) => pr.headRefName),
      doneHeads: all.filter((pr) => pr.state !== "OPEN").map((pr) => pr.headRefName),
      inRange,
   })
      .map((r) => {
         const work = branchWork(r.branch);
         if (!work?.commits.length) return null;
         return {
            branch: r.branch,
            owner: loginFor(mostCommon(work.commits.map((c) => c.author))),
            ...work,
         };
      })
      .filter(Boolean);

   const authors = authorTotals([...prs, ...branches], {
      loginOf: loginFor,
      isBot,
      nameOf: nameFor,
   });
   const strip = (item) => {
      const { commits, ...rest } = item;
      return { ...rest, commitsInRange: commits.length };
   };
   return {
      at: now,
      branch,
      stages: chain,
      gaps,
      prs: prs
         .map(strip)
         .sort(
            (a, b) =>
               b.commitsInRange - a.commitsInRange ||
               String(b.lastCommitAt).localeCompare(String(a.lastCommitAt)),
         ),
      branches: branches.map(strip).sort((a, b) => b.commitsInRange - a.commitsInRange),
      authors,
      commits: new Set([...prs, ...branches].flatMap((i) => i.commits.map((c) => c.sha))).size,
   };
};
