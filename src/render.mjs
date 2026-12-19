import { autoHighlight, linesPerAuthor, pickThemes } from "./highlights.mjs";
import { locale } from "./i18n.mjs";
import { insights } from "./insights.mjs";

// One HTML page with three 1080×1350 images: overview, who did what, AI. Charts are hand-written
// inline SVG (no chart library). Dark palette: zinc neutrals, OKLCH category hues for bars only.
// The images are read on a phone at ~400 px wide (×0.37), so no text is smaller than 22 px.

const MINUS = "\u2212";

export const escapeHtml = (value) =>
   String(value).replace(
      /[&<>"']/g,
      (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch],
   );

const weekdayIndex = (date) => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
const localDay = (iso, tz) =>
   new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(iso));

const initials = (name) =>
   name
      .replace(/^git:/, "")
      .split(/[\s_-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join("");

const firstName = (name) => name.split(/\s+/)[0];

/** `claude-opus-5-5` → `Opus 5.5`; other (local) model ids as they are, without the vendor. */
export const modelLabel = (model) => {
   const m = model.match(/^claude-([a-z]+)-(\d+)-(\d+)/);
   if (!m) return model.replace(/^.*\//, "");
   return `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}.${m[3]}`;
};

/** Model colour by family: the same in the table and in the commit bars. */
const MODEL_COLORS = [
   [/opus/i, "var(--c4)"],
   [/sonnet/i, "var(--c2)"],
   [/haiku/i, "var(--c6)"],
   [/fable/i, "var(--c7)"],
   [/antigravity|gemini/i, "var(--c3)"],
   [/codex|gpt/i, "var(--c1)"],
];
const modelColor = (name) =>
   MODEL_COLORS.find(([pattern]) => pattern.test(name))?.[1] ?? "var(--c5)";

// --- SVG ------------------------------------------------------------------------------------

/** Column with rounded top corners. */
const columnPath = (x, y, w, h, r) => {
   const rr = Math.min(r, w / 2, h);
   return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
};

/**
 * Column chart. `groups`: `[{ label, highlight, values: [{ value, color }] }]`. Every column has its
 * value on top, so no axis labels or grid lines are needed.
 */
export const barChart = ({
   width,
   height,
   groups,
   format,
   barWidth = 48,
   gap = 8,
   labelEvery = 1,
   valuesOnly = null,
}) => {
   const top = 44;
   const bottom = 44;
   const plotH = height - top - bottom;
   const max = Math.max(1, ...groups.flatMap((g) => g.values.map((v) => v.value)));
   const groupW = width / Math.max(1, groups.length);
   const out = [
      `<line x1="0" x2="${width}" y1="${top + plotH + 0.5}" y2="${top + plotH + 0.5}" class="axis"/>`,
   ];
   groups.forEach((group, i) => {
      const k = group.values.length;
      const w = Math.min(barWidth, (groupW * 0.72 - gap * (k - 1)) / k);
      let x = i * groupW + (groupW - (w * k + gap * (k - 1))) / 2;
      for (const { value, color } of group.values) {
         // A non-zero value is at least 6 px tall, so a small number is still visible
         const h = value > 0 ? Math.max(6, (value / max) * plotH) : 0;
         const y = top + plotH - h;
         out.push(
            value > 0
               ? `<path d="${columnPath(x, y, w, h, 8)}" style="fill:${color}"/>`
               : `<rect x="${x}" y="${top + plotH - 3}" width="${w}" height="3" rx="1.5" style="fill:var(--stroke)"/>`,
            // Many columns: only the highlighted ones carry a value, or the numbers overlap
            valuesOnly && !valuesOnly(group)
               ? ""
               : `<text x="${x + w / 2}" y="${y - 12}" class="v${value ? "" : " zero"}" text-anchor="middle">${format(value)}</text>`,
         );
         x += w + gap;
      }
      const nearHighlight =
         labelEvery > 1 && (groups[i - 1]?.highlight || groups[i + 1]?.highlight);
      if (group.highlight || (i % labelEvery === 0 && !nearHighlight))
         out.push(
            `<text x="${i * groupW + groupW / 2}" y="${top + plotH + 34}" class="xl${group.highlight ? " hi" : ""}" text-anchor="middle">${escapeHtml(group.label)}</text>`,
         );
   });
   return `<svg class="chart" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${out.join("")}</svg>`;
};

// --- Blocks ---------------------------------------------------------------------------------

const header = (data, index, total) => `
   <header class="top">
      <div class="brand">${data.logoSvg ?? `<span class="mark">${escapeHtml((data.repo.split("/")[1] ?? "?")[0].toUpperCase())}</span>`}<span>${escapeHtml(data.repo)}</span></div>
      <span class="page">${index}/${total}</span>
   </header>`;

const heading = (title, sub, aside = "") => `
   <div class="heading">
      <div><h1>${title}</h1><p class="sub">${sub}</p></div>
      ${aside}
   </div>`;

const footnote = (text) => `<footer class="foot">${text}</footer>`;

const kpi = (value, label, sub = "") =>
   `<div class="card kpi"><div class="kpi-value">${value}</div><div class="kpi-label">${label}</div>${sub ? `<div class="kpi-sub">${sub}</div>` : ""}</div>`;

/** Horizontal bar list: label, bar, value. Colour goes on the bar only, never on text. */
const barList = (rows, format) => {
   const max = Math.max(1, ...rows.map((r) => r.value));
   const items = rows.map(
      (r) =>
         `<li><span class="bl">${escapeHtml(r.label)}</span><span class="track"><i style="width:${r.value ? Math.max(2, (r.value / max) * 100).toFixed(1) : 0}%;background:${r.color}"></i></span><span class="bv">${format(r.value)}</span></li>`,
   );
   return `<ul class="bars">${items.join("") || '<li class="muted">—</li>'}</ul>`;
};

const releaseBadge = (release, data, L) => {
   if (!release) return "";
   const day = release.at ? L.day(localDay(release.at, data.tz)) : "";
   if (release.tag)
      return `<div class="badge ok"><i></i><span><b>${escapeHtml(release.tag)}</b><small>${escapeHtml(L.t.release)}${day ? ` · ${escapeHtml(day)}` : ""}</small></span></div>`;
   const last = day ? `<small>${escapeHtml(L.t.lastRelease(day))}</small>` : "";
   return release.equal
      ? `<div class="badge ok"><i></i><span><b>${escapeHtml(L.t.prodEqual(release.prod, release.branch))}</b>${last}</span></div>`
      : `<div class="badge wait"><i></i><span><b>${escapeHtml(L.t.prodBehind(release.prod, release.branch))}</b>${last}</span></div>`;
};

const TYPE_COLORS = {
   feat: "var(--c1)",
   fix: "var(--c5)",
   refactor: "var(--c4)",
   test: "var(--c3)",
   docs: "var(--c2)",
   chore: "var(--c6)",
   other: "var(--stroke)",
};

const areaLabel = (area, count, L) => {
   if (area === "other") return L.t.otherCount(count);
   if (area === "root") return L.t.rootFiles;
   return area.replace(/^(apps|services|libs|crates)\//, "").replace(/^packages\//, "pkg/");
};

/** Column label: hour, weekday, day of month or month. */
const bucketLabel = (period, key, L) => {
   if (period === "day") return key;
   if (period === "year") return L.months[Number(key.slice(5, 7)) - 1];
   if (period === "month") return String(Number(key.slice(8, 10)));
   return L.weekdays[weekdayIndex(key)];
};

const chipLabel = (label, L) => (typeof L.t[label] === "string" ? L.t[label] : label);

// --- 1: overview ----------------------------------------------------------------------------

const overviewSlide = (data, total, L, options) => {
   const t = data.totals;
   const period = data.period ?? "week";
   const buckets = data.buckets ?? data.days.map((d) => ({ key: d.date, commits: d.commits }));
   const busiest = [...buckets].sort((a, b) => b.commits - a.commits)[0];
   const types = Object.entries(data.commitTypes ?? {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([type, value]) => ({
         label: type === "other" ? L.t.other : type,
         color: TYPE_COLORS[type] ?? TYPE_COLORS.other,
         value,
      }));
   const areas = data.areas
      .filter((a) => a.area !== "other")
      .slice(0, 6)
      .map((a) => ({
         label: areaLabel(a.area, a.count, L),
         value: a.added + a.deleted,
         color: "var(--c2)",
      }));
   const hues = ["var(--c4)", "var(--c3)", "var(--c1)", "var(--c2)", "var(--c6)"];
   const labels = (data.closedLabels ?? []).map((l, i) => ({
      label: l.label,
      value: l.count,
      color: hues[i % hues.length],
   }));
   const dailyGroups = buckets.map((d) => ({
      label: bucketLabel(period, d.key, L),
      highlight: d === busiest && d.commits > 0,
      values: [{ value: d.commits, color: d === busiest ? "var(--c2)" : "var(--c2-dim)" }],
   }));
   // More than a week of columns needs the whole width; past 14 only some labels and values fit
   const many = dailyGroups.length > 7;
   const dense = dailyGroups.length > 14;
   const shownChips = (data.chips ?? []).filter((c) => c.count > 0);
   const chips = shownChips
      .map(
         (c) =>
            `<div class="stat"><b>${L.number(c.count)}</b><span>${escapeHtml(chipLabel(c.label, L))}${c.span ? `<em>${escapeHtml(c.span)}</em>` : ""}</span></div>`,
      )
      .join("");
   const themeLabel = options.themeLabels?.[0];
   const lastKpi = themeLabel
      ? kpi(L.number(t.themesClosed ?? 0), escapeHtml(L.t.themesClosed(themeLabel)))
      : kpi(L.number(data.authors.length), L.t.contributors);
   // A repo without PRs or issues gets numbers it does have: merged branches, active days
   const activeDays = buckets.filter((d) => d.commits > 0).length;
   const activeLabel =
      period === "day" ? L.h.activeHours : period === "year" ? L.h.activeDays : L.t.activeDays;
   const activeCount =
      period === "year" ? data.days.filter((d) => d.commits > 0).length : activeDays;
   const kpis = [
      !t.prs && t.merges ? kpi(L.number(t.merges), L.t.merges) : kpi(L.number(t.prs), L.t.prs),
      kpi(L.number(t.commits), L.t.commits),
      ...(t.issuesOpened || t.issuesClosed
         ? [
              kpi(L.number(t.issuesOpened), L.t.issuesOpened),
              kpi(L.number(t.issuesClosed), L.t.issuesClosed),
           ]
         : [
              kpi(L.number(activeCount), activeLabel),
              kpi(
                 L.number(activeCount ? t.commits / activeCount : 0),
                 period === "day" ? L.h.perHour : L.t.perDay,
              ),
           ]),
   ];
   const star = (label) => (t.generatedAdded ? label : label.replace(/\*$/, ""));
   const card = (title, body, wide = false) =>
      `<div class="card${wide ? " wide" : ""}"><div class="card-title">${title}</div>${body}</div>`;
   const files = (data.topFiles ?? []).map((f) => ({
      label: f.file.split("/").slice(-2).join("/"),
      value: f.added + f.deleted,
      color: "var(--c6)",
   }));
   // Lists with something to say; a repo without Conventional Commits or issues gets top files
   const lists = [
      types.some((x) => x.label !== L.t.other)
         ? card(L.t.commitTypes, barList(types, L.number))
         : "",
      card(L.t.areas, barList(areas, L.short)),
      labels.length
         ? card(
              `${L.t.closedIssues} <span class="muted">${L.t.byLabel}</span>`,
              barList(labels, L.number),
           )
         : "",
      files.length ? card(L.t.topFiles, barList(files, L.short)) : "",
   ]
      .filter(Boolean)
      .slice(0, 3);
   const dailyCard = (wide) =>
      card(
         L.chartTitle[period] ?? L.t.daily,
         barChart({
            width: wide ? 916 : 400,
            height: 236,
            barWidth: wide ? 72 : 52,
            gap: dense ? 2 : 8,
            format: L.number,
            groups: dailyGroups,
            labelEvery: dense ? (period === "day" ? 3 : 5) : 1,
            valuesOnly: dense ? (g) => g.highlight : null,
         }),
         wide,
      );
   const cards = many
      ? [...lists.slice(0, 2), dailyCard(true)]
      : lists.length >= 3
        ? [lists[0], lists[1], dailyCard(false), lists[2]]
        : [...lists, dailyCard(true)];

   return `
   <section class="slide">
      ${header(data, options.index ?? 1, total)}
      ${heading(L.periodTitle[period] ?? L.t.overviewTitle, `${escapeHtml(L.range(data.from, data.to))} · ${escapeHtml(data.ref.replace(/^[^/]+\//, ""))} ${L.t.branch}`, releaseBadge(data.release, data, L))}
      <div class="kpis">
         ${kpis.join("")}
         ${kpi(`<span class="add">+${L.number(t.added)}</span>`, star(L.t.added))}
         ${kpi(`<span class="del">${MINUS}${L.number(t.deleted)}</span>`, star(L.t.deleted))}
         ${kpi(L.number(t.files), star(L.t.files))}
         ${lastKpi}
      </div>
      <div class="grid2">${cards.join("")}</div>
      ${chips ? `<div class="card stats" style="--n:${shownChips.length}">${chips}</div>` : ""}
      ${t.generatedAdded ? footnote(escapeHtml(L.t.generatedNote(L.short(t.generatedAdded)))) : ""}
   </section>`;
};

// --- 2: who did what ------------------------------------------------------------------------

/** Right side of a theme line: `#12 · 3 PR`, or `Th · 14 commits` for work without a PR. */
const refOf = (h, L, period = "week") => {
   if (h.number) return `#${h.number}${h.prs > 1 ? ` · ${h.prs} PR` : ""}`;
   const count = L.t.commitsN(h.prs);
   if (h.kind !== "day" || !h.date || period === "day") return count;
   return `${period === "week" ? L.weekdays[weekdayIndex(h.date)] : L.day(h.date)} · ${count}`;
};

const teamSlide = (data, total, L, options = {}) => {
   const authors = data.authors.slice(0, 3);
   const perAuthor = linesPerAuthor(authors.length);
   const items =
      data.highlights?.items ?? pickThemes(data.themes ?? [], perAuthor).map(autoHighlight);
   const themeCount = new Map();
   for (const theme of data.themes ?? [])
      themeCount.set(theme.author, (themeCount.get(theme.author) ?? 0) + 1);
   const cards = authors
      .map((a) => {
         const mine = items.filter((h) => h.author === a.login).slice(0, perAuthor);
         const lines = mine
            .map(
               (h) =>
                  `<li><span class="hl"><b>${escapeHtml(h.head)}</b>${h.text ? ` — ${escapeHtml(h.text)}` : ""}</span><span class="ref">${escapeHtml(refOf(h, L, data.period))}</span></li>`,
            )
            .join("");
         const stat = (value, label) => `<span><b>${value}</b> ${label}</span>`;
         const login = a.login.startsWith("git:") ? "" : `@${escapeHtml(a.login)}`;
         return `
      <div class="card author">
         <div class="who">
            <span class="avatar">${escapeHtml(initials(a.name))}</span>
            <div class="name">${escapeHtml(a.name)}</div>
            <div class="login">${login}</div>
         </div>
         <div class="author-stats">
            ${a.prs ? stat(L.number(a.prs), L.t.pr) : ""}
            ${stat(L.number(a.commits), L.t.commit)}
            ${a.issuesOpened ? stat(L.number(a.issuesOpened), L.t.issue) : ""}
            <span><b class="add">+${L.short(a.added)}</b> / <b class="del">${MINUS}${L.short(a.deleted)}</b> ${L.t.lines}</span>
            ${stat(L.number(themeCount.get(a.login) ?? 0), L.t.themes)}
         </div>
         ${lines ? `<ul class="highlights">${lines}</ul>` : ""}
      </div>`;
      })
      .join("");
   const source = data.highlights?.source === "llm" ? L.t.teamNoteLlm : L.t.teamNoteAuto;
   return `
   <section class="slide">
      ${header(data, options.index ?? 2, total)}
      ${heading(
         L.t.teamTitle,
         escapeHtml(
            data.totals.prs
               ? L.t.teamSub(L.number(data.totals.prs), L.number(data.authors.length))
               : L.t.teamSubCommits(L.number(data.totals.commits), L.number(data.authors.length)),
         ),
      )}
      ${cards}
      ${data.authors.length > authors.length ? `<p class="more">${escapeHtml(L.t.moreAuthors(data.authors.length - authors.length))}</p>` : ""}
      ${footnote(escapeHtml(`${source} ${L.t.teamNoteTail}`))}
   </section>`;
};

// --- 3: AI ----------------------------------------------------------------------------------

/** Adds the token reports of several machines into one model list. */
export const mergeUsage = (byLogin) => {
   const models = new Map();
   let sessions = 0;
   let subagents = 0;
   for (const usage of Object.values(byLogin ?? {})) {
      sessions += usage.sessions ?? 0;
      subagents += usage.subagents ?? 0;
      for (const m of usage.models ?? []) {
         const item = models.get(m.model) ?? {
            model: m.model,
            responses: 0,
            input: 0,
            output: 0,
            read: 0,
            write5m: 0,
            write1h: 0,
            usd: m.usd === null ? null : 0,
         };
         for (const k of ["responses", "input", "output", "read", "write5m", "write1h"])
            item[k] += m[k];
         if (item.usd !== null && m.usd !== null) item.usd += m.usd;
         models.set(m.model, item);
      }
   }
   return { models: [...models.values()], sessions, subagents };
};

const aiSlide = (data, total, L, options = {}) => {
   const usd = (n) => (n > 0 && n < 1 ? "&lt;$1" : `$${L.number(n)}`);
   const usage = mergeUsage(data.ai?.tokens);
   const fresh = (m) => m.input + m.output + m.write5m + m.write1h;
   const all = (m) => fresh(m) + m.read;
   const tokens = usage.models.reduce((s, m) => s + all(m), 0);
   const reads = usage.models.reduce((s, m) => s + m.read, 0);
   const freshTotal = usage.models.reduce((s, m) => s + fresh(m), 0);
   const dollars = usage.models.reduce((s, m) => s + (m.usd ?? 0), 0);
   const commits = data.authors.reduce((s, a) => s + (a.commits ?? 0), 0);
   const aiCommits = data.authors.reduce((s, a) => s + (a.aiCommits ?? 0), 0);
   const hasTokens = (a) => Boolean(data.ai?.tokens?.[a.login]);

   const models = [...usage.models].sort((a, b) => all(b) - all(a)).slice(0, 5);
   const maxModel = Math.max(1, ...models.map(all));
   const modelRows = models
      .map(
         (m) => `
         <tr>
            <td class="m">${escapeHtml(modelLabel(m.model))}</td>
            <td><span class="track"><i style="width:${Math.max(2, (all(m) / maxModel) * 100).toFixed(1)}%;background:${modelColor(m.model)}"></i></span></td>
            <td class="r">${L.tokens(all(m))}</td>
            <td class="r">${L.tokens(fresh(m))}</td>
            <td class="r">${m.usd === null ? "—" : m.usd < 1 ? usd(m.usd) : `≈${usd(m.usd)}`}</td>
         </tr>`,
      )
      .join("");

   // Commit trailers: per author, the share of each AI co-author; commits without AI — grey
   const trailerRows = data.authors
      .slice(0, 3)
      .map((a) => {
         const entries = Object.entries(a.models ?? {}).sort((x, y) => y[1] - x[1]);
         const plain = Math.max(0, (a.commits ?? 0) - (a.aiCommits ?? 0));
         const segments = [
            ...entries.map(
               ([name, n]) => `<i style="flex:${n};background:${modelColor(name)}"></i>`,
            ),
            plain ? `<i style="flex:${plain};background:var(--stroke)"></i>` : "",
         ].join("");
         const legend = [
            ...entries.map(
               ([name, n]) =>
                  `<span><i style="background:${modelColor(name)}"></i>${escapeHtml(name.replace(/^Claude\s+/, ""))} <b>${n}</b></span>`,
            ),
            plain
               ? `<span><i style="background:var(--stroke)"></i>${L.t.noAi} <b>${plain}</b></span>`
               : "",
         ].join("");
         return `
         <div class="trailer">
            <div class="trailer-head"><b>${escapeHtml(firstName(a.name))}</b><span class="muted">${escapeHtml(L.t.withAi(L.number(a.aiCommits ?? 0), L.number(a.commits ?? 0)))}</span></div>
            <div class="stack">${segments}</div>
            <div class="legend">${legend}</div>
         </div>`;
      })
      .join("");

   const who = (list) => list.map((a) => firstName(a.name)).join(", ");
   const withTokens = data.authors.filter(hasTokens);
   const without = data.authors.filter((a) => !hasTokens(a)).slice(0, 3);
   const note = [
      withTokens.length ? L.t.tokensFrom(who(withTokens)) : L.t.noTokenData,
      without.length ? L.t.trailersOnly(who(without)) : "",
   ]
      .filter(Boolean)
      .join(" ");

   const aiKpi = kpi(
      L.percent(aiCommits, commits),
      L.t.aiCommits,
      `${L.number(aiCommits)} / ${L.number(commits)}`,
   );
   const tools = new Set(data.authors.flatMap((a) => Object.keys(a.models ?? {})));
   // Without a token export only the commit trailers are known
   const kpis = models.length
      ? [
           kpi(L.tokens(tokens), L.t.totalTokens, L.t.fromCache(L.percent(reads, tokens))),
           kpi(L.tokens(freshTotal), L.t.newTokens, L.t.noCacheReads),
           kpi(L.number(usage.sessions), L.t.sessions, L.t.subagents(L.number(usage.subagents))),
           aiKpi,
        ]
      : [aiKpi, kpi(L.number(tools.size), L.t.aiTools)];

   return `
   <section class="slide">
      ${header(data, options.index ?? 3, total)}
      ${heading(L.t.aiTitle, L.t.aiSub)}
      <div class="kpis" style="--n:${kpis.length}">${kpis.join("")}</div>
      ${
         models.length
            ? `<p class="price">${L.t.price(usd(dollars))}</p>
      <div class="card">
         <div class="card-title">${L.t.models}</div>
         <table class="models">
            <thead><tr><th>${L.t.model}</th><th></th><th class="r">${L.t.total}</th><th class="r">${L.t.fresh}</th><th class="r">${L.t.cost}</th></tr></thead>
            <tbody>${modelRows}</tbody>
         </table>
      </div>`
            : ""
      }
      <div class="card">
         <div class="card-title">${L.t.trailers} <span class="muted">Co-Authored-By</span></div>
         ${trailerRows}
      </div>
      ${footnote(escapeHtml(note))}
   </section>`;
};

// --- 3: how we work -------------------------------------------------------------------------

/** Weekday × hour heat map; a cell's opacity follows its commit count. */
const heatMap = (grid, L, width = 916) => {
   const left = 48;
   const top = 4;
   const gap = 3;
   const cell = (width - left - gap * 23) / 24;
   const rowH = 23;
   const max = Math.max(1, ...grid.flat());
   const out = [];
   grid.forEach((row, d) => {
      const y = top + d * (rowH + gap);
      out.push(
         `<text x="0" y="${y + rowH / 2 + 8}" class="xl">${escapeHtml(L.weekdays[d])}</text>`,
      );
      row.forEach((n, hour) => {
         const x = left + hour * (cell + gap);
         const fill = n
            ? `color-mix(in oklab,var(--c1) ${Math.round(25 + (n / max) * 75)}%,var(--card))`
            : "var(--track)";
         out.push(
            `<rect x="${x.toFixed(1)}" y="${y}" width="${cell.toFixed(1)}" height="${rowH}" rx="5" style="fill:${fill}"/>`,
         );
      });
   });
   const labelsY = top + 7 * (rowH + gap) + 26;
   for (const hour of [0, 3, 6, 9, 12, 15, 18, 21])
      out.push(
         `<text x="${(left + hour * (cell + gap) + cell / 2).toFixed(1)}" y="${labelsY}" class="xl" text-anchor="middle">${String(hour).padStart(2, "0")}</text>`,
      );
   const height = labelsY + 6;
   return `<svg class="chart" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${out.join("")}</svg>`;
};

const SIZE_COLORS = { S: "var(--c1)", M: "var(--c6)", L: "var(--c3)", XL: "var(--c5)" };

const healthSlide = (data, total, L, options = {}) => {
   const h = data.health;
   const t = data.totals;
   const period = data.period ?? "week";
   const card = (title, body, cls = "") =>
      `<div class="card${cls ? ` ${cls}` : ""}"><div class="card-title">${title}</div>${body}</div>`;

   const kpis = [
      h.speed && t.prs
         ? kpi(L.duration(h.speed.medianHours), L.h.prMedian, L.h.p90(L.duration(h.speed.p90Hours)))
         : kpi(L.number(data.days.filter((d) => d.commits > 0).length), L.h.activeDays),
      h.speed && t.prs
         ? kpi(
              L.percent(h.speed.noReview, t.prs),
              L.h.noReview,
              L.h.reviewsPer(L.decimal(h.speed.reviewsPerPr, 1).replace(/[.,]0$/, "")),
           )
         : kpi(L.number(h.streak?.days ?? 0), L.h.streak),
      h.backlog
         ? kpi(
              L.number(h.backlog.end),
              L.h.backlog,
              L.h.backlogChange(h.backlog.end - h.backlog.start),
           )
         : null,
      kpi(L.number(h.newContributors?.length ?? 0), L.h.newPeople),
   ].filter(Boolean);

   const activity =
      period === "day"
         ? card(
              `${L.h.activity} <span class="muted">${L.h.activityDaySub}</span>`,
              barChart({
                 width: 916,
                 height: 236,
                 gap: 2,
                 format: L.number,
                 labelEvery: 3,
                 groups: (data.buckets ?? []).map((b) => ({
                    label: b.key,
                    values: [{ value: b.commits, color: "var(--c1)" }],
                 })),
              }),
           )
         : card(
              `${L.h.activity} <span class="muted">${L.h.activitySub}</span>`,
              heatMap(h.activity.grid, L),
           );

   const sizes = h.sizes
      ? card(
           `${L.h.sizes} <span class="muted">${L.h.sizesSub}</span>`,
           barList(
              [
                 ["S", "< 50"],
                 ["M", "< 300"],
                 ["L", "< 1000"],
                 ["XL", "1000+"],
              ].map(([size, range]) => ({
                 label: `${size} · ${range}`,
                 value: h.sizes[size],
                 color: SIZE_COLORS[size],
              })),
              L.number,
           ),
        )
      : "";
   const record = (label, value) =>
      value ? `<li><span class="muted">${label}</span><b>${value}</b></li>` : "";
   const records = [
      record(
         L.h.busiestDay,
         h.busiest &&
            `${escapeHtml(L.day(h.busiest.date))} · ${escapeHtml(L.h.commitsN(h.busiest.commits))}`,
      ),
      h.streak?.days > 1 ? record(L.h.longestStreak, escapeHtml(L.h.days(h.streak.days))) : "",
      record(
         L.h.biggestPr,
         h.sizes?.biggest &&
            `#${h.sizes.biggest.number} · ${escapeHtml(L.h.linesN(L.short(h.sizes.biggest.lines)))}`,
      ),
      record(
         L.h.slowestPr,
         h.speed?.slowest &&
            `#${h.speed.slowest.number} · ${escapeHtml(L.duration(h.speed.slowest.hours))}`,
      ),
   ].join("");
   const recordsCard = records
      ? card(L.h.records, `<ul class="records">${records}</ul>`, sizes ? "" : "wide")
      : "";

   const items = insights(data, options.insights);
   const lines = items
      .map(
         (i) =>
            `<li class="${i.kind}"><i>${i.kind === "good" ? "✓" : "!"}</i><span>${escapeHtml(L.insight[i.key](i.values, L))}</span></li>`,
      )
      .join("");

   return `
   <section class="slide">
      ${header(data, options.index ?? 3, total)}
      ${heading(L.h.healthTitle, escapeHtml(L.range(data.from, data.to)))}
      <div class="kpis" style="--n:${kpis.length}">${kpis.join("")}</div>
      ${activity}
      ${sizes || recordsCard ? `<div class="grid2">${sizes}${recordsCard}</div>` : ""}
      ${card(L.h.insights, lines ? `<ul class="insights">${lines}</ul>` : `<p class="muted">${L.h.noInsights}</p>`)}
   </section>`;
};

// --- 4: timeline (month, year) ----------------------------------------------------------------

const timelineSlide = (data, total, L, options = {}) => {
   const period = data.period;
   const rows = data.timeline ?? [];
   const label = (row) =>
      period === "year" ? L.months[Number(row.key.slice(5, 7)) - 1] : L.span(row.from, row.to);
   const max = Math.max(1, ...rows.map((r) => r.commits));
   const busiest = rows.reduce((a, b) => (b.commits > (a?.commits ?? 0) ? b : a), null);
   const h = data.health ?? {};
   const kpis = [
      busiest
         ? kpi(
              escapeHtml(label(busiest)),
              L.h.busiestRow[period],
              escapeHtml(L.h.commitsN(L.number(busiest.commits))),
           )
         : "",
      h.streak?.days
         ? kpi(
              L.number(h.streak.days),
              L.h.streak,
              h.streak.from ? escapeHtml(L.span(h.streak.from, h.streak.to)) : "",
           )
         : "",
      h.busiest
         ? kpi(
              escapeHtml(L.day(h.busiest.date)),
              L.h.busiestDay,
              escapeHtml(L.h.commitsN(L.number(h.busiest.commits))),
           )
         : "",
   ].filter(Boolean);
   const list = rows
      .map(
         (r) => `
         <li${r === busiest ? ' class="hi"' : ""}>
            <div class="tl-row">
               <b>${escapeHtml(label(r))}</b>
               <span class="track"><i style="width:${r.commits ? Math.max(2, (r.commits / max) * 100).toFixed(1) : 0}%;background:${r === busiest ? "var(--c2)" : "var(--c2-dim)"}"></i></span>
               <span class="n">${escapeHtml(L.h.commitsN(L.number(r.commits)))}</span>
               <span class="n muted">${r.prs ? escapeHtml(L.h.prsN(L.number(r.prs))) : ""}</span>
            </div>
            ${r.themes.length ? `<div class="tl-themes">${r.themes.map((x) => escapeHtml(x)).join(" · ")}</div>` : ""}
         </li>`,
      )
      .join("");
   return `
   <section class="slide">
      ${header(data, options.index ?? 4, total)}
      ${heading(L.h.timelineTitle[period], `${escapeHtml(L.h.timelineSub[period])} · ${escapeHtml(L.range(data.from, data.to))}`)}
      ${kpis.length ? `<div class="kpis" style="--n:${kpis.length}">${kpis.join("")}</div>` : ""}
      <div class="card"><ul class="timeline${rows.length > 6 ? " dense" : ""}">${list}</ul></div>
   </section>`;
};

// --- 5: in flight (work not on the branch yet) -------------------------------------------------

const clock = (iso, tz) =>
   new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
   }).format(new Date(iso));

const MAX_OPEN_PRS = 4;

const inFlightSlide = (data, total, L, options = {}) => {
   const f = data.inFlight;
   const F = L.f;
   const when = (iso) => (iso ? `${L.day(localDay(iso, data.tz))} ${clock(iso, data.tz)}` : "—");
   const since = (iso) => L.duration(Math.max(0, (Date.parse(f.at) - Date.parse(iso)) / 3_600_000));
   const nameOf = (login) =>
      f.authors.find((a) => a.login === login)?.name ?? login.replace(/^git:/, "");
   const lines = (added, deleted) =>
      `<b class="add">+${L.short(added)}</b> / <b class="del">${MINUS}${L.short(deleted)}</b>`;

   // Delivery chain: nodes with their last change, a status on each arrow
   const parts = [];
   f.stages.forEach((stage, i) => {
      if (i > 0) {
         const gap = f.gaps[i - 1];
         const state = gap.equal ? "ok" : gap.items.length ? "wait" : "diff";
         const label = gap.equal
            ? F.equal
            : gap.items.length
              ? F.waiting(
                   gap.items.length,
                   gap.items.every((x) => x.number),
                )
              : F.differ;
         const age = gap.oldest ? `<small>${escapeHtml(F.since(since(gap.oldest)))}</small>` : "";
         parts.push(
            `<div class="st-gap ${state}"><span>${escapeHtml(label)}</span><i></i>${age}</div>`,
         );
      }
      parts.push(
         `<div class="st-node"><b>${escapeHtml(stage.name)}</b><small>${escapeHtml(when(stage.last?.at))}</small></div>`,
      );
   });
   const waitingLists = f.gaps
      .filter((g) => g.items.length)
      .map((g) => {
         const shown = g.items.slice(0, 2);
         return `<div class="st-list"><ul>${shown
            .map(
               (x) =>
                  `<li><span class="muted">${escapeHtml(g.from)} → ${escapeHtml(g.to)}</span> ${x.number ? `<b>#${x.number}</b> ` : ""}${escapeHtml(x.title)}</li>`,
            )
            .join("")}</ul></div>`;
      })
      .join("");
   // Only two waiting changes per step fit; the rest is a count in the title
   const hidden = f.gaps
      .filter((g) => g.items.length > 2)
      .map(
         (g) =>
            ` <span class="muted">· ${escapeHtml(g.from)} → ${escapeHtml(g.to)}: ${escapeHtml(F.more(g.items.length - 2))}</span>`,
      )
      .join("");
   const track =
      f.stages.length > 1
         ? `<div class="card"><div class="card-title">${F.track}${hidden}</div><div class="st-track">${parts.join("")}</div>${waitingLists}</div>`
         : "";

   const work = [...f.prs, ...f.branches];
   const added = work.reduce((s, x) => s + (x.added ?? 0), 0);
   const deleted = work.reduce((s, x) => s + (x.deleted ?? 0), 0);
   const drafts = f.prs.filter((p) => p.draft).length;
   const kpis = [
      kpi(L.number(f.prs.length), F.openPrs, drafts ? F.drafts(L.number(drafts)) : ""),
      kpi(L.number(f.commits), F.commits, F.thisPeriod),
      kpi(L.short(added + deleted), F.lines),
      kpi(L.number(f.branches.length), F.branches),
   ];

   const shownPrs = f.prs.slice(0, MAX_OPEN_PRS);
   const prRows = shownPrs
      .map((p) => {
         const meta = [
            nameOf(p.owner),
            L.h.days(p.ageDays),
            p.commitsInRange ? F.commitsInRange(p.commitsInRange) : F.noCommits,
            p.draft ? "draft" : "",
         ]
            .filter(Boolean)
            .join(" · ");
         return `<li${p.commitsInRange ? "" : ' class="quiet"'}><div class="fl-row"><b>#${p.number}</b><span class="fl-t">${escapeHtml(p.title)}</span><span class="fl-l">${lines(p.added, p.deleted)}</span></div><div class="fl-meta">${escapeHtml(meta)}</div></li>`;
      })
      .join("");
   const morePrs = f.prs.length - shownPrs.length;
   const prCard = f.prs.length
      ? `<div class="card"><div class="card-title">${F.prsTitle} <span class="muted">${escapeHtml(F.into(f.branch))}${morePrs > 0 ? ` · ${escapeHtml(F.morePrs(morePrs))}` : ""}</span></div><ul class="fl">${prRows}</ul></div>`
      : "";

   const authorRows = f.authors
      .slice(0, 3)
      .map(
         (a) =>
            `<li><span>${escapeHtml(a.name)}</span><b>${escapeHtml(F.authorLine(L.number(a.commits), L.number(a.prs)))}</b></li>`,
      )
      .join("");
   const branchRows = f.branches
      .slice(0, 2)
      .map(
         (b) =>
            `<li><span>${escapeHtml(b.branch)}</span><b>${escapeHtml(L.h.commitsN(b.commitsInRange))}</b></li>`,
      )
      .join("");
   const moreBranches = f.branches.length - 2;
   const authorsCard = authorRows
      ? `<div class="card${branchRows ? "" : " wide"}"><div class="card-title">${F.authors}</div><ul class="records">${authorRows}</ul></div>`
      : "";
   const branchesCard = branchRows
      ? `<div class="card${authorRows ? "" : " wide"}"><div class="card-title">${F.branchesTitle}</div><ul class="records">${branchRows}${moreBranches > 0 ? `<li class="muted">${escapeHtml(F.moreBranches(moreBranches))}</li>` : ""}</ul></div>`
      : "";

   return `
   <section class="slide">
      ${header(data, options.index ?? 5, total)}
      ${heading(F.title, escapeHtml(F.sub(f.branch, L.day(localDay(f.at, data.tz)))))}
      ${track}
      <div class="kpis">${kpis.join("")}</div>
      ${prCard}
      ${authorsCard || branchesCard ? `<div class="grid2">${authorsCard}${branchesCard}</div>` : ""}
   </section>`;
};

/** Something to show: open PRs, branches, or a stage that waits. */
const hasInFlight = (data) => {
   const f = data.inFlight;
   return Boolean(f && (f.prs.length || f.branches.length || f.gaps.some((g) => !g.equal)));
};

const SLIDES = [
   ["01-overview", overviewSlide],
   ["02-team", teamSlide],
   ["03-health", healthSlide],
   ["04-timeline", timelineSlide],
   ["05-inflight", inFlightSlide],
   ["06-ai", aiSlide],
];
export const SLIDE_NAMES = SLIDES.map(([name]) => name);

/** The AI image is left out when the period has neither a token export nor an AI co-author. */
const hasAi = (data) =>
   Object.keys(data.ai?.tokens ?? {}).length > 0 || data.authors.some((a) => a.aiCommits > 0);

const SHOWN = {
   "03-health": (data) => Boolean(data.health),
   "04-timeline": (data) =>
      (data.period === "month" || data.period === "year") && (data.timeline ?? []).length > 0,
   "05-inflight": hasInFlight,
   "06-ai": hasAi,
};

/** Names of the images this period gets. Older `recap.json` files have no health or timeline. */
export const slideNames = (data) => SLIDE_NAMES.filter((name) => SHOWN[name]?.(data) ?? true);
export const SLIDE_SIZE = { width: 1080, height: 1350 };

const fontFaces = (fonts) =>
   Object.entries(fonts)
      .map(
         ([weight, base64]) =>
            `@font-face{font-family:"Outfit";font-weight:${weight};font-style:normal;src:url(data:font/woff2;base64,${base64}) format("woff2");}`,
      )
      .join("\n");

/**
 * The whole page. `fonts` — `{ 400: base64, … }` (empty — system font), `logoSvg` — inline SVG
 * markup for the header, `lang` — `uz` or `en`, `themeLabels` — from the config.
 */
export const renderHtml = (
   data,
   { fonts = {}, logoSvg = null, lang = "uz", themeLabels = [], insights: limits = {} } = {},
) => {
   const L = locale(lang);
   const withLogo = { ...data, logoSvg };
   const shown = SLIDES.filter(([name]) => slideNames(data).includes(name));
   const slides = shown
      .map(([name, slide], i) =>
         slide(withLogo, shown.length, L, { themeLabels, insights: limits, index: i + 1 }).replace(
            '<section class="slide',
            `<section data-name="${name}" class="slide`,
         ),
      )
      .join("\n");
   return `<!doctype html>
<html lang="${L.lang}">
<head>
<meta charset="utf-8">
<title>${escapeHtml(L.periodTitle[data.period ?? "week"] ?? L.t.overviewTitle)} · ${escapeHtml(L.range(data.from, data.to))}</title>
<style>
${fontFaces(fonts)}
:root{
   --bg:#09090b;--card:#18181b;--card-2:#27272a;--fg:#fafafa;--muted:#a1a1aa;--accent:#50d95b;
   /* A slightly lighter border survives JPEG recompression in chat apps */
   --line:color-mix(in oklab,var(--fg) 14%,var(--card));--stroke:#3f3f46;--track:#27272a;
   /* Category hues: bars and dots only, never text */
   --c1:oklch(0.74 0.17 149);--c2:oklch(0.7 0.14 255);--c3:oklch(0.8 0.14 70);--c4:oklch(0.7 0.16 295);
   --c5:oklch(0.72 0.17 15);--c6:oklch(0.76 0.12 200);--c7:oklch(0.72 0.18 335);
   --c2-dim:color-mix(in srgb,var(--c2) 45%,var(--card));
   /* Status: added / deleted lines and release state */
   --add:oklch(76.5% 0.177 163.223);--add-text:oklch(84.5% 0.143 164.978);
   --del-text:oklch(80.8% 0.114 19.571);--warn-line:oklch(82.8% 0.189 84.429);
}
*{box-sizing:border-box;margin:0;padding:0}
body{background:#000;font-family:"Outfit",system-ui,sans-serif;color:var(--fg);-webkit-font-smoothing:antialiased}
.slide{position:relative;width:${SLIDE_SIZE.width}px;height:${SLIDE_SIZE.height}px;overflow:hidden;padding:48px 56px 44px;display:flex;flex-direction:column;gap:18px;background:var(--bg)}
.slide+.slide{margin-top:24px}
.top{display:flex;justify-content:space-between;align-items:center;font-size:22px;color:var(--muted);height:40px;flex:none}
.brand{display:flex;align-items:center;gap:14px;font-weight:500}
.brand svg{height:40px;width:auto;fill:var(--accent)}
.mark{display:grid;place-items:center;width:40px;height:40px;border-radius:12px;background:var(--accent);color:#0b1a0d;font-weight:700;font-size:22px}
.page{padding:4px 14px;border:1px solid var(--line);border-radius:999px;font-size:22px;font-variant-numeric:tabular-nums}
.heading{display:flex;justify-content:space-between;align-items:flex-end;gap:24px;flex:none}
h1{font-size:68px;font-weight:700;letter-spacing:-.03em;line-height:1;white-space:nowrap}
.sub{font-size:26px;color:var(--muted);margin-top:12px}
.badge{display:flex;align-items:center;gap:14px;padding:14px 22px;border:1px solid var(--line);border-radius:20px;background:var(--card);flex:none}
.badge i{width:12px;height:12px;border-radius:50%;flex:none}
.badge.ok i{background:var(--add)}.badge.wait i{background:var(--warn-line)}
.badge span{display:flex;flex-direction:column;line-height:1.2}
.badge b{font-size:24px;font-weight:600}
.badge small{font-size:22px;color:var(--muted)}
.card{background:var(--card);border:1px solid var(--line);border-radius:22px;padding:22px 26px}
.card.grow{flex:1;min-height:0}
.card-title{font-size:24px;font-weight:600;margin-bottom:14px}
.card-title .muted{font-weight:400;font-size:22px;margin-left:6px}
.muted{color:var(--muted)}
.add{color:var(--add-text)}.del{color:var(--del-text)}
.foot{margin-top:auto;font-size:22px;color:var(--muted);line-height:1.35;flex:none}
.more{color:var(--muted);font-size:22px}
svg.chart{display:block;overflow:visible}
svg text{font-family:"Outfit",system-ui,sans-serif;fill:var(--fg)}
svg .v{font-size:24px;font-weight:600;font-variant-numeric:tabular-nums}
svg .zero{fill:var(--muted);font-weight:400}
svg .xl{font-size:22px;fill:var(--muted);font-weight:500}
svg .xl.hi{fill:var(--fg);font-weight:700}
svg .axis{stroke:var(--stroke);stroke-width:1}
.kpis{display:grid;grid-template-columns:repeat(var(--n,4),minmax(0,1fr));gap:14px;flex:none}
.kpi{padding:16px 22px;display:flex;flex-direction:column;gap:6px}
.kpi-value{font-size:46px;font-weight:700;letter-spacing:-.03em;line-height:1;font-variant-numeric:tabular-nums;white-space:nowrap}
.kpi-label{font-size:22px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kpi-sub{font-size:22px;color:var(--muted);font-variant-numeric:tabular-nums;margin-top:-2px}
.grid2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px;flex:none}
.card.wide{grid-column:1/-1}
.bars{list-style:none;display:flex;flex-direction:column;gap:10px}
.bars li{display:grid;grid-template-columns:164px 1fr 100px;align-items:center;gap:14px;font-size:22px}
.bl{color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.track{display:block;height:14px;border-radius:7px;background:var(--track);overflow:hidden}
.track i{display:block;height:100%;border-radius:7px}
.bv{text-align:right;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
.stats{display:grid;grid-template-columns:repeat(var(--n),1fr);padding:18px 0;flex:none}
.stat{display:flex;align-items:center;gap:14px;padding:0 26px}
.stat+.stat{border-left:1px solid var(--line)}
.stat b{font-size:40px;font-weight:700;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.stat span{display:flex;flex-direction:column;font-size:22px;line-height:1.2}
.stat em{font-style:normal;color:var(--muted);font-variant-numeric:tabular-nums}
.author{display:flex;flex-direction:column;gap:10px;flex:none;padding-top:18px;padding-bottom:10px}
.who{display:flex;align-items:center;gap:16px}
.avatar{display:grid;place-items:center;width:56px;height:56px;border-radius:50%;background:var(--card-2);color:var(--fg);font-weight:600;font-size:22px;box-shadow:inset 0 0 0 1px var(--line);flex:none}
.name{font-size:30px;font-weight:600}
.login{font-size:22px;color:var(--muted)}
.author-stats{display:flex;flex-wrap:wrap;gap:4px 26px;font-size:24px;color:var(--muted);font-variant-numeric:tabular-nums}
.author-stats b{font-weight:700;font-size:28px;color:var(--fg)}
.author-stats b.add{color:var(--add-text)}.author-stats b.del{color:var(--del-text)}
.highlights{list-style:none;display:flex;flex-direction:column}
.highlights li{display:flex;align-items:baseline;gap:14px;padding:7px 0;border-top:1px solid var(--line);font-size:24px;line-height:1.3}
.hl{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hl b{font-weight:600}
.ref{color:var(--muted);font-size:22px;white-space:nowrap;font-variant-numeric:tabular-nums}
.price{font-size:24px;flex:none;margin-top:-4px}
.price b{font-weight:600}
table.models{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
.models th{font-size:22px;font-weight:400;color:var(--muted);text-align:left;padding:0 8px 10px}
.models th.r{text-align:right}
.models td{font-size:24px;padding:12px 8px;border-top:1px solid var(--line)}
.models td.m{font-weight:600;white-space:nowrap;width:170px}
.models td:nth-child(2){width:300px}
.r{text-align:right;white-space:nowrap}
.trailer{display:flex;flex-direction:column;gap:10px;padding:14px 0;border-top:1px solid var(--line)}
.trailer:first-of-type{border-top:0;padding-top:0}
.trailer-head{display:flex;justify-content:space-between;align-items:baseline;font-size:24px}
.trailer-head b{font-weight:600}
.trailer-head .muted{font-size:22px}
.stack{display:flex;height:16px;border-radius:8px;overflow:hidden;gap:2px;background:var(--track)}
.stack i{display:block;height:100%}
.legend{display:flex;flex-wrap:wrap;gap:6px 24px;font-size:22px;color:var(--muted)}
.legend span{display:inline-flex;align-items:center;gap:8px}
.legend i{width:12px;height:12px;border-radius:3px}
.legend b{color:var(--fg);font-weight:600}
.records{list-style:none;display:flex;flex-direction:column}
.records li{display:flex;justify-content:space-between;align-items:baseline;gap:14px;padding:9px 0;border-top:1px solid var(--line);font-size:22px}
.records li:first-child{border-top:0;padding-top:0}
.records b{font-size:24px;font-weight:600;white-space:nowrap;font-variant-numeric:tabular-nums}
.insights{list-style:none;display:flex;flex-direction:column;gap:8px}
.insights li{display:flex;align-items:flex-start;gap:14px;font-size:24px;line-height:1.3}
.insights i{display:grid;place-items:center;width:30px;height:30px;border-radius:50%;font-style:normal;font-weight:700;font-size:20px;flex:none;color:#0b0b0d}
.insights .good i{background:var(--add)}.insights .warn i{background:var(--warn-line)}
.st-track{display:flex;align-items:center;gap:10px}
.st-node{display:flex;flex-direction:column;gap:2px;padding:12px 18px;border-radius:16px;background:var(--card-2);border:1px solid var(--line);flex:none}
.st-node b{font-size:26px;font-weight:700}
.st-node small{font-size:20px;color:var(--muted);white-space:nowrap}
.st-gap{flex:1;display:flex;flex-direction:column;align-items:center;gap:6px;min-width:0}
.st-gap span{font-size:22px;font-weight:600;white-space:nowrap}
.st-gap small{font-size:20px;color:var(--muted);white-space:nowrap}
.st-gap i{display:block;width:100%;height:4px;border-radius:2px;background:var(--stroke);position:relative}
.st-gap i::after{content:"";position:absolute;right:-2px;top:-6px;border:8px solid transparent;border-left:12px solid var(--stroke);border-right:0}
.st-gap.ok span{color:var(--add-text)}.st-gap.ok i,.st-gap.ok i::after{background:var(--add)}
.st-gap.ok i::after{background:none;border-left-color:var(--add)}
.st-gap.wait span{color:var(--warn-line)}.st-gap.wait i{background:var(--warn-line)}
.st-gap.wait i::after{border-left-color:var(--warn-line)}
.st-gap.diff span{color:var(--muted)}
.st-list{margin-top:14px;font-size:22px}
.st-list ul{list-style:none;margin-top:6px;display:flex;flex-direction:column;gap:4px}
.st-list li{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.st-list b{font-weight:600}
.fl{list-style:none;display:flex;flex-direction:column}
.fl li{padding:8px 0;border-top:1px solid var(--line)}
.fl li:first-child{border-top:0;padding-top:0}
.fl li.quiet{opacity:.6}
.fl-row{display:flex;align-items:baseline;gap:12px;font-size:24px}
.fl-row>b{font-weight:700;font-variant-numeric:tabular-nums}
.fl-t{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fl-l{white-space:nowrap;font-size:22px;color:var(--muted);font-variant-numeric:tabular-nums}
.fl-l b{font-weight:600}
.fl-meta{font-size:21px;color:var(--muted);margin-top:2px}
.records li span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.timeline{list-style:none;display:flex;flex-direction:column}
.timeline li{padding:12px 0;border-top:1px solid var(--line)}
.timeline li:first-child{border-top:0;padding-top:0}
.timeline.dense li{padding:5px 0}
.timeline.dense .tl-themes{margin-top:0}
.tl-row{display:grid;grid-template-columns:150px 1fr 150px 90px;align-items:center;gap:16px;font-size:24px}
.tl-row b{font-weight:600;white-space:nowrap}
.timeline li.hi .tl-row b{color:var(--fg)}
.tl-row .n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.tl-themes{font-size:22px;color:var(--muted);margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
</style>
</head>
<body>
${slides}
</body>
</html>
`;
};
