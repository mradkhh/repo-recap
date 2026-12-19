// «Who did what» lines. `collect.mjs` groups PRs by theme (an epic/spec issue or the parent of a
// ticket); an LLM writes a short name and text per group. Without an LLM — the issue title.
// Numbers (#N, PR count) never come from the LLM, only from the data.

export const PER_AUTHOR = 7;

/** Lines that fit under each author card: one author gets the whole image. */
export const linesPerAuthor = (authors) => (authors <= 1 ? 15 : authors === 2 ? PER_AUTHOR : 4);

/** Short name of a title: `Design system: kit and …` → `Design system`. */
export const shortHead = (title) => {
   const conventional = title.match(/^[a-z]+(?:\([^)]*\))?!?:\s*(.*)$/);
   const text = (conventional ? conventional[1] : title).replace(/\s*\([^)]*\)\s*$/, "");
   const colon = text.indexOf(": ");
   return colon > 0 && colon < 40 ? text.slice(0, colon) : text;
};

const restOf = (title) => {
   const head = shortHead(title);
   const index = title.indexOf(head);
   return title
      .slice(index + head.length)
      .replace(/^:\s*/, "")
      .replace(/^\((.*)\)$/, "$1")
      .trim();
};

/** The `limit` largest themes of each author. */
export const pickThemes = (themes, limit = PER_AUTHOR) => {
   const byAuthor = new Map();
   for (const theme of themes) {
      const list = byAuthor.get(theme.author) ?? [];
      if (list.length < limit) list.push(theme);
      byAuthor.set(theme.author, list);
   }
   return [...byAuthor.values()].flat();
};

/** A line without an LLM: the short name in bold, the rest of the title as text. */
export const autoHighlight = (theme) => ({
   author: theme.author,
   number: theme.number,
   prs: theme.prs.length,
   ...(theme.kind ? { kind: theme.kind, date: theme.date } : {}),
   head: shortHead(theme.title),
   text: restOf(theme.title) || (theme.prs.length === 1 ? shortHead(theme.prs[0].title) : ""),
});

const PERIOD_WORDS = {
   day: ["daily", "today"],
   week: ["weekly", "this week"],
   month: ["monthly", "this month"],
   year: ["yearly", "this year"],
};

export const llmPrompt = (themes, language, period = "week") => {
   const [adjective, when] = PERIOD_WORDS[period] ?? PERIOD_WORDS.week;
   const groups = themes.map((t, i) => ({
      key: `g${i + 1}`,
      theme: t.title,
      prs: t.prs.slice(0, 12).map((pr) => pr.title),
   }));
   return `You write one-line highlights for a ${adjective} engineering recap image. Write in ${language}.
For each group write:
- "head": the feature or area name, 1–3 words. Keep product terms exactly as they appear in the titles.
A group is a PR theme, a merged branch, or the commits of one day; "prs" holds PR or commit titles.
- "text": what was done ${when}, at most 48 characters, starts lowercase, no trailing period, no issue or PR numbers, no emoji.
Prefer concrete outcomes over process words. Do not invent facts that are not in the titles.
Return only a JSON object, no prose, no code fence: {"g1": {"head": "...", "text": "..."}, ...} with exactly these keys.

Groups:
${JSON.stringify(groups, null, 1)}`;
};

/** LLM answer → lines. A missing or broken key falls back to the automatic line. */
export const parseLlm = (answer, themes) => {
   const json = answer.slice(answer.indexOf("{"), answer.lastIndexOf("}") + 1);
   let parsed = {};
   try {
      parsed = JSON.parse(json);
   } catch {
      parsed = {};
   }
   const clean = (s, max) =>
      typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, max) : "";
   return themes.map((theme, i) => {
      const auto = autoHighlight(theme);
      const item = parsed[`g${i + 1}`];
      const head = clean(item?.head, 40);
      const text = clean(item?.text, 64);
      return head ? { ...auto, head, text } : auto;
   });
};

/**
 * Lines and their source. `ask(prompt) → string` — usually `claude -p`; `null` — no LLM.
 * An LLM error never stops the recap.
 */
export const writeHighlights = (
   themes,
   ask,
   language = "English",
   limit = PER_AUTHOR,
   period = "week",
) => {
   const picked = pickThemes(themes, limit);
   if (!ask || !picked.length) return { source: "auto", items: picked.map(autoHighlight) };
   try {
      return { source: "llm", items: parseLlm(ask(llmPrompt(picked, language, period)), picked) };
   } catch (error) {
      process.stderr.write(`LLM failed (${error.message.split("\n")[0]}) — automatic lines\n`);
      return { source: "auto", items: picked.map(autoHighlight) };
   }
};
