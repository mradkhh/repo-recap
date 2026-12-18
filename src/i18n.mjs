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
