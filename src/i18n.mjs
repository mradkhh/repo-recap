// Interface text and number formats for the images. `uz` — Uzbek (Latin), `en` — English.

const NBSP = "\u00a0";

const UZ_MONTHS = [
   "yanvar",
   "fevral",
   "mart",
   "aprel",
   "may",
   "iyun",
   "iyul",
   "avgust",
   "sentabr",
   "oktabr",
   "noyabr",
   "dekabr",
];
const EN_MONTHS = [
   "Jan",
   "Feb",
   "Mar",
   "Apr",
   "May",
   "Jun",
   "Jul",
   "Aug",
   "Sep",
   "Oct",
   "Nov",
   "Dec",
];

const parts = (date) => date.split("-").map(Number);

const uz = {
   lang: "uz",
   llmLanguage: "Uzbek (Latin script). Use the plain apostrophe ' in o' and g'",
   weekdays: ["Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya"],
   number: (n) =>
      Math.round(n)
         .toString()
         .replace(/\B(?=(\d{3})+(?!\d))/g, NBSP),
   decimal: (n, digits) => n.toFixed(digits).replace(".", ","),
   units: { thousand: "ming", million: "mln", billion: "mlrd" },
   unitSep: NBSP,
   range(from, to) {
      const [fy, fm, fd] = parts(from);
      const [ty, tm, td] = parts(to);
      const m = (i) => UZ_MONTHS[i - 1];
      if (from === to) return `${fy}-yil ${fd}-${m(fm)}`;
      if (fy === ty && fm === tm) return `${fy}-yil ${fd}–${td}-${m(fm)}`;
      if (fy === ty) return `${fy}-yil ${fd}-${m(fm)} – ${td}-${m(tm)}`;
      return `${fy}-yil ${fd}-${m(fm)} – ${ty}-yil ${td}-${m(tm)}`;
   },
   day: (date) => `${parts(date)[2]}-${UZ_MONTHS[parts(date)[1] - 1]}`,
   months: ["Yan", "Fev", "Mar", "Apr", "May", "Iyn", "Iyl", "Avg", "Sen", "Okt", "Noy", "Dek"],
   /** `2026-12-14`, `2026-12-20` → `14–20 dek`; across months `29 dek – 4 yan`. */
   span(from, to) {
      const [, fm, fd] = parts(from);
      const [, tm, td] = parts(to);
      const m = (i) => uz.months[i - 1].toLowerCase();
      if (from === to) return `${fd} ${m(fm)}`;
      return fm === tm ? `${fd}–${td} ${m(fm)}` : `${fd} ${m(fm)} – ${td} ${m(tm)}`;
   },
   duration: (hours) =>
      hours < 48 ? `${Math.max(1, Math.round(hours))} soat` : `${uz.decimal(hours / 24, 1)} kun`,
   periodTitle: { day: "Kun yakuni", week: "Hafta yakuni", month: "Oy yakuni", year: "Yil yakuni" },
   chartTitle: {
      day: "Soatlik commit'lar",
      week: "Kunlik commit'lar",
      month: "Kunlik commit'lar",
      year: "Oylik commit'lar",
   },
   h: {
      activeHours: "faol soat",
      perHour: "commit soatiga",
      healthTitle: "Ish sifati",
      healthSub: "Tezlik, hajm, ish vaqti va xulosalar",
      prMedian: "PR median vaqti",
      p90: (d) => `p90 — ${d}`,
      noReview: "review'siz merge",
      reviewsPer: (n) => `${n} review PR'ga`,
      backlog: "ochiq issue oxirida",
      backlogChange: (n) => `${n > 0 ? "+" : n < 0 ? "\u2212" : "±"}${Math.abs(n)} davrda`,
      newPeople: "yangi muallif",
      activeDays: "faol kun",
      streak: "kun ketma-ket",
      activity: "Qachon ishlanadi",
      activitySub: "commit'lar, hafta kuni × soat",
      activityDaySub: "commit'lar, soat bo'yicha",
      sizes: "PR hajmi",
      sizesSub: "qator",
      records: "Rekordlar",
      busiestDay: "Eng faol kun",
      longestStreak: "Eng uzun seriya",
      biggestPr: "Eng katta PR",
      slowestPr: "Eng uzoq PR",
      days: (n) => `${n} kun`,
      commitsN: (n) => `${n} commit`,
      linesN: (n) => `${n} qator`,
      insights: "Xulosalar",
      noInsights: "Bu davr uchun xulosa chiqarishga ma'lumot yetarli emas.",
      timelineTitle: { month: "Oy xronikasi", year: "Yil xronikasi" },
      timelineSub: {
         month: "Har hafta: commit, PR va asosiy mavzular",
         year: "Har oy: commit, PR va asosiy mavzular",
      },
      busiestRow: { month: "Eng faol hafta", year: "Eng faol oy" },
      prsN: (n) => `${n} PR`,
   },
   f: {
      title: "Yo'ldagi ishlar",
      sub: (branch, day) => `${branch}'ga hali tushmagan ish · holat: ${day}`,
      track: "Yetkazish yo'li",
      equal: "✓ teng",
      differ: "teng emas",
      waiting: (n, prs) => `${n} ${prs ? "PR" : "o'zgarish"} kutmoqda`,
      since: (age) => `${age}dan beri`,
      morePrs: (n) => `+${n} PR yana`,
      more: (n) => `+${n} yana`,
      moreBranches: (n) => `+${n} branch yana`,
      openPrs: "ochiq PR",
      drafts: (n) => `${n} draft`,
      commits: "commit yo'lda",
      thisPeriod: "shu davrda",
      lines: "yo'ldagi qator",
      branches: "PR'siz branch",
      prsTitle: "Ochiq PR'lar",
      into: (branch) => `→ ${branch}`,
      commitsInRange: (n) => `${n} commit davrda`,
      noCommits: "davrda commit yo'q",
      authors: "Kim nimada ishlayapti",
      authorLine: (commits, prs) => `${commits} commit · ${prs} PR`,
      branchesTitle: "PR'siz branch'lar",
   },
   insight: {
      slowPrs: (v, L) =>
         `PR'lar sekin merge bo'lyapti: median ${L.duration(v.hours)} (chegara ${v.limit} soat)`,
      fastPrs: (v, L) => `PR'lar tez merge bo'ladi: median ${L.duration(v.hours)}`,
      noReview: (v) => `${v.count} / ${v.prs} PR boshqa odam review'isiz merge qilindi`,
      bigPrs: (v) => `${v.count} / ${v.prs} PR juda katta (1000+ qator) — kichikroq bo'lish kerak`,
      reverts: (v) => `${v.count} ta revert — merge'dan oldin tekshiruvni kuchaytirish kerak`,
      manyFixes: (v, L) => `Tuzatish ko'p: commit'larning ${L.percent(v.count, v.commits)} — fix`,
      fewTests: (v) => `Test kam: ${v.tests} test fayli, ${v.code} kod fayli o'zgardi`,
      goodTests: (v) => `Test yaxshi: ${v.tests} test fayli, ${v.code} kod fayli o'zgardi`,
      busFactor: (v, L) =>
         `Bilim bitta odamda: ${v.name} — commit'larning ${L.percent(v.commits, v.total)}`,
      overtime: (v) =>
         `Ortiqcha yuklama: ${v.total} commit'dan ${v.night} tunda, ${v.weekend} dam olish kuni`,
      backlogUp: (v) => `Backlog o'sdi: +${v.change}, ochiq ${v.end} issue`,
      backlogDown: (v) => `Backlog kamaydi: \u2212${v.change}, ochiq ${v.end} issue`,
      stalePrs: (v) => `${v.count} PR 14 kundan ortiq ochiq turibdi`,
      streak: (v) => `${v.days} kun ketma-ket commit bo'ldi`,
      newPeople: (v) =>
         `Yangi muallif: ${v.names.slice(0, 3).join(", ")}${v.count > 3 ? ` +${v.count - 3}` : ""}`,
      cleanup: (v, L) => `Kod tozalandi: ${L.number(v.deleted)} qator kamaydi`,
      stageWaiting: (v) => `${v.to} ${v.count} ta o'zgarishni ${v.days} kundan beri kutmoqda`,
      bigOpenPr: (v, L) =>
         `#${v.number} ochiq PR juda katta: ${L.short(v.lines)} qator, ${v.days} kun`,
   },
   t: {
      overviewTitle: "Hafta yakuni",
      branch: "branch",
      prs: "PR merge qilindi",
      merges: "branch merge",
      activeDays: "faol kun",
      perDay: "commit kuniga",
      topFiles: "Eng ko'p o'zgargan fayllar",
      commitsN: (n) => `${n} commit`,
      commits: "commit",
      issuesOpened: "issue ochildi",
      issuesClosed: "issue yopildi",
      added: "qator qo'shildi*",
      deleted: "qator o'chirildi*",
      files: "fayl o'zgardi*",
      contributors: "muallif",
      themesClosed: (label) => `${label} yopildi`,
      commitTypes: "Commit turlari",
      areas: "Eng ko'p o'zgargan joy",
      daily: "Kunlik commit'lar",
      closedIssues: "Yopilgan issue'lar",
      byLabel: "label bo'yicha",
      other: "boshqa",
      otherCount: (n) => `boshqa (${n})`,
      rootFiles: "ildiz fayllar",
      generatedNote: (n) => `* Avtomatik fayllarsiz: lock, snapshot va boshqalar yana +${n} qator.`,
      tests: "yangi test fayli",
      migrations: "migratsiya",
      adrs: "ADR",
      prodEqual: (prod, ref) => `${prod} = ${ref}`,
      prodBehind: (prod, ref) => `${ref} ${prod}'dan oldinda`,
      lastRelease: (day) => `oxirgi reliz: ${day}`,
      release: "oxirgi reliz",
      teamTitle: "Kim nima qildi",
      teamSub: (prs, authors) =>
         `${prs} PR · ${authors} muallif · PR'lar mavzu bo'yicha guruhlangan`,
      pr: "PR",
      commit: "commit",
      issue: "issue",
      lines: "qator",
      themes: "mavzu",
      teamNoteLlm: "Mavzu qatorlari: LLM, PR va commit sarlavhalaridan. Raqamlar: git va GitHub.",
      teamNoteAuto: "Mavzu qatorlari: issue va PR sarlavhalari. Raqamlar: git va GitHub.",
      teamNoteTail: "Qatorlar avtomatik fayllarsiz.",
      teamSubCommits: (commits, authors) =>
         `${commits} commit · ${authors} muallif · commit'lar branch va kun bo'yicha`,
      moreAuthors: (n) => `+${n} muallif yana`,
      aiTitle: "AI bilan ishlash",
      aiSub: "Model, token va commit'lardagi AI izi",
      totalTokens: "token jami",
      fromCache: (pct) => `${pct} — keshdan`,
      newTokens: "yangi token",
      noCacheReads: "kesh o'qishsiz",
      sessions: "sessiya",
      subagents: (n) => `+${n} subagent`,
      aiCommits: "commit AI bilan",
      aiTools: "AI vosita commit'larda",
      price: (usd) =>
         `Anthropic API ro'yxat narxida ≈ <b>${usd}</b> <span class="muted">· obunada bu to'lov emas</span>`,
      models: "Modellar",
      model: "Model",
      total: "jami",
      fresh: "yangi",
      cost: "narxi",
      trailers: "Commit'larda AI izi",
      withAi: (ai, all) => `${ai} / ${all} commit AI bilan`,
      noAi: "AI'siz",
      tokensFrom: (names) => `Tokenlar: ${names} mashinasidagi Claude Code.`,
      noTokenData: "Token ma'lumoti berilmagan.",
      trailersOnly: (names) => `${names} — faqat commit trailer'lari.`,
   },
};

const en = {
   lang: "en",
   llmLanguage: "English",
   weekdays: ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"],
   number: (n) =>
      Math.round(n)
         .toString()
         .replace(/\B(?=(\d{3})+(?!\d))/g, ","),
   decimal: (n, digits) => n.toFixed(digits),
   units: { thousand: "k", million: "M", billion: "B" },
   unitSep: "",
   range(from, to) {
      const [fy, fm, fd] = parts(from);
      const [ty, tm, td] = parts(to);
      const m = (i) => EN_MONTHS[i - 1];
      if (from === to) return `${m(fm)} ${fd}, ${fy}`;
      if (fy === ty && fm === tm) return `${m(fm)} ${fd}–${td}, ${fy}`;
      if (fy === ty) return `${m(fm)} ${fd} – ${m(tm)} ${td}, ${fy}`;
      return `${m(fm)} ${fd}, ${fy} – ${m(tm)} ${td}, ${ty}`;
   },
   day: (date) => `${EN_MONTHS[parts(date)[1] - 1]} ${parts(date)[2]}`,
   months: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
   /** `2026-12-14`, `2026-12-20` → `Dec 14–20`; across months `Dec 29 – Jan 4`. */
   span(from, to) {
      const [, fm, fd] = parts(from);
      const [, tm, td] = parts(to);
      const m = (i) => en.months[i - 1];
      if (from === to) return `${m(fm)} ${fd}`;
      return fm === tm ? `${m(fm)} ${fd}–${td}` : `${m(fm)} ${fd} – ${m(tm)} ${td}`;
   },
   duration: (hours) =>
      hours < 48 ? `${Math.max(1, Math.round(hours))} h` : `${en.decimal(hours / 24, 1)} days`,
   periodTitle: {
      day: "Day in review",
      week: "Week in review",
      month: "Month in review",
      year: "Year in review",
   },
   chartTitle: {
      day: "Commits per hour",
      week: "Commits per day",
      month: "Commits per day",
      year: "Commits per month",
   },
   h: {
      activeHours: "active hours",
      perHour: "commits per hour",
      healthTitle: "How we work",
      healthSub: "Speed, size, working hours and conclusions",
      prMedian: "PR median time",
      p90: (d) => `p90 — ${d}`,
      noReview: "unreviewed",
      reviewsPer: (n) => `${n} reviews per PR`,
      backlog: "open issues at end",
      backlogChange: (n) => `${n > 0 ? "+" : n < 0 ? "\u2212" : "±"}${Math.abs(n)} this period`,
      newPeople: "new contributors",
      activeDays: "active days",
      streak: "day streak",
      activity: "When we work",
      activitySub: "commits, weekday × hour",
      activityDaySub: "commits by hour",
      sizes: "PR size",
      sizesSub: "lines",
      records: "Records",
      busiestDay: "Busiest day",
      longestStreak: "Longest streak",
      biggestPr: "Biggest PR",
      slowestPr: "Slowest PR",
      days: (n) => (n === 1 ? "1 day" : `${n} days`),
      commitsN: (n) => (n === 1 ? "1 commit" : `${n} commits`),
      linesN: (n) => `${n} lines`,
      insights: "Conclusions",
      noInsights: "Not enough data in this period for a conclusion.",
      timelineTitle: { month: "Month timeline", year: "Year timeline" },
      timelineSub: {
         month: "Each week: commits, PRs and main themes",
         year: "Each month: commits, PRs and main themes",
      },
      busiestRow: { month: "Busiest week", year: "Busiest month" },
      prsN: (n) => (n === 1 ? "1 PR" : `${n} PRs`),
   },
   f: {
      title: "In flight",
      sub: (branch, day) => `Not in ${branch} yet · as of ${day}`,
      track: "Delivery",
      equal: "✓ in sync",
      differ: "out of sync",
      waiting: (n, prs) => `${n} ${prs ? (n === 1 ? "PR" : "PRs") : "changes"} waiting`,
      since: (age) => `for ${age}`,
      morePrs: (n) => `+${n} more PRs`,
      more: (n) => `+${n} more`,
      moreBranches: (n) => `+${n} more branches`,
      openPrs: "open PRs",
      drafts: (n) => `${n} drafts`,
      commits: "commits in flight",
      thisPeriod: "this period",
      lines: "lines in flight",
      branches: "no-PR branches",
      prsTitle: "Open PRs",
      into: (branch) => `→ ${branch}`,
      commitsInRange: (n) => (n === 1 ? "1 commit this period" : `${n} commits this period`),
      noCommits: "no commits this period",
      authors: "Who works on what",
      authorLine: (commits, prs) =>
         `${commits} ${commits === "1" ? "commit" : "commits"} · ${prs} ${prs === "1" ? "PR" : "PRs"}`,
      branchesTitle: "Branches without PR",
   },
   insight: {
      slowPrs: (v, L) => `PRs merge slowly: median ${L.duration(v.hours)} (limit ${v.limit} h)`,
      fastPrs: (v, L) => `PRs merge fast: median ${L.duration(v.hours)}`,
      noReview: (v) => `${v.count} of ${v.prs} PRs merged without another person's review`,
      bigPrs: (v) => `${v.count} of ${v.prs} PRs are huge (1000+ lines) — split them`,
      reverts: (v) => `${v.count} reverts — check more before merging`,
      manyFixes: (v, L) => `Many fixes: ${L.percent(v.count, v.commits)} of commits are fix`,
      fewTests: (v) => `Few tests: ${v.tests} test files vs ${v.code} code files changed`,
      goodTests: (v) => `Good test coverage: ${v.tests} test files vs ${v.code} code files changed`,
      busFactor: (v, L) =>
         `Knowledge sits with one person: ${v.name} made ${L.percent(v.commits, v.total)} of commits`,
      overtime: (v) =>
         `Overtime: of ${v.total} commits, ${v.night} at night, ${v.weekend} on weekends`,
      backlogUp: (v) => `Backlog grew: +${v.change}, ${v.end} issues open`,
      backlogDown: (v) => `Backlog shrank: \u2212${v.change}, ${v.end} issues open`,
      stalePrs: (v) => `${v.count} PRs open for more than 14 days`,
      streak: (v) => `${v.days} days in a row with commits`,
      newPeople: (v) =>
         `New contributors: ${v.names.slice(0, 3).join(", ")}${v.count > 3 ? ` +${v.count - 3}` : ""}`,
      cleanup: (v, L) => `Code cleaned up: ${L.number(v.deleted)} fewer lines`,
      stageWaiting: (v) => `${v.to} has waited ${v.days} days for ${v.count} changes`,
      bigOpenPr: (v, L) =>
         `Open PR #${v.number} is huge: ${L.short(v.lines)} lines, ${v.days} days`,
   },
   t: {
      overviewTitle: "Week in review",
      branch: "branch",
      prs: "PRs merged",
      merges: "branches merged",
      activeDays: "active days",
      perDay: "commits per day",
      topFiles: "Most changed files",
      commitsN: (n) => (n === 1 ? "1 commit" : `${n} commits`),
      commits: "commits",
      issuesOpened: "issues opened",
      issuesClosed: "issues closed",
      added: "lines added*",
      deleted: "lines deleted*",
      files: "files changed*",
      contributors: "contributors",
      themesClosed: (label) => `${label} closed`,
      commitTypes: "Commit types",
      areas: "Most changed areas",
      daily: "Commits per day",
      closedIssues: "Closed issues",
      byLabel: "by label",
      other: "other",
      otherCount: (n) => `other (${n})`,
      rootFiles: "root files",
      generatedNote: (n) =>
         `* Generated files excluded: lockfiles, snapshots and similar add +${n} more lines.`,
      tests: "new test files",
      migrations: "migrations",
      adrs: "ADRs",
      prodEqual: (prod, ref) => `${prod} = ${ref}`,
      prodBehind: (prod, ref) => `${ref} ahead of ${prod}`,
      lastRelease: (day) => `last release: ${day}`,
      release: "latest release",
      teamTitle: "Who did what",
      teamSub: (prs, authors) => `${prs} PRs · ${authors} contributors · PRs grouped by theme`,
      pr: "PRs",
      commit: "commits",
      issue: "issues",
      lines: "lines",
      themes: "themes",
      teamNoteLlm: "Theme lines: an LLM, from PR and commit titles. Numbers: git and GitHub.",
      teamNoteAuto: "Theme lines: issue and PR titles. Numbers: git and GitHub.",
      teamNoteTail: "Lines exclude generated files.",
      teamSubCommits: (commits, authors) =>
         `${commits} commits · ${authors} contributors · commits grouped by branch and day`,
      moreAuthors: (n) => `+${n} more contributors`,
      aiTitle: "Working with AI",
      aiSub: "Models, tokens and AI co-authors in commits",
      totalTokens: "total tokens",
      fromCache: (pct) => `${pct} from cache`,
      newTokens: "new tokens",
      noCacheReads: "no cache reads",
      sessions: "sessions",
      subagents: (n) => `+${n} subagents`,
      aiCommits: "commits with AI",
      aiTools: "AI tools in commits",
      price: (usd) =>
         `At Anthropic API list price ≈ <b>${usd}</b> <span class="muted">· not a bill on a subscription</span>`,
      models: "Models",
      model: "Model",
      total: "total",
      fresh: "new",
      cost: "cost",
      trailers: "AI in commits",
      withAi: (ai, all) => `${ai} / ${all} commits with AI`,
      noAi: "no AI",
      tokensFrom: (names) => `Tokens: Claude Code of ${names}.`,
      noTokenData: "No token data provided.",
      trailersOnly: (names) => `${names} — commit trailers only.`,
   },
};

export const LOCALES = { uz, en };

export const locale = (lang = "uz") => {
   const l = LOCALES[lang];
   if (!l) throw new Error(`Unknown language "${lang}": use ${Object.keys(LOCALES).join(" or ")}`);
   const short = (n) =>
      n >= 10_000
         ? `${l.decimal(n / 1000, n >= 100_000 ? 0 : 1)}${l.unitSep}${l.units.thousand}`
         : l.number(n);
   const tokens = (n) => {
      if (n >= 1e9) return `${l.decimal(n / 1e9, 2)}${l.unitSep}${l.units.billion}`;
      if (n >= 1e6) return `${l.decimal(n / 1e6, n >= 1e8 ? 0 : 1)}${l.unitSep}${l.units.million}`;
      return short(n);
   };
   const percent = (part, whole) =>
      whole ? `${l.decimal((part / whole) * 100, 1).replace(/[.,]0$/, "")}%` : "0%";
   return { ...l, short, tokens, percent };
};
