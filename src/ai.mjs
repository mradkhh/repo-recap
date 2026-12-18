import { createReadStream, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { localDate } from "./collect.mjs";

// Claude Code token usage for the AI image, read from `~/.claude/projects` transcripts.
// Only aggregate numbers come out (model, tokens, sessions); message text is never kept.

/** USD per 1M tokens, Anthropic pricing page (2026-12-18). Cache writes differ by TTL. */
export const PRICES = {
   "claude-opus-5-5": { input: 4, write5m: 5, write1h: 8, read: 0.2, output: 20 },
   "claude-sonnet-5-5": { input: 2, write5m: 2.5, write1h: 4, read: 0.1, output: 10 },
   "claude-haiku-5-5": { input: 0.1, write5m: 0.125, write1h: 0.2, read: 0.01, output: 0.5 },
   "claude-fable-5-2": { input: 8, write5m: 10, write1h: 16, read: 0.2, output: 40 },
};
// Haiku 5.5: a request whose prompt (cache included) is over 100K tokens costs 5×
const HAIKU_LONG = { model: "claude-haiku-5-5", above: 100_000, factor: 5 };

/** One response's usage → token columns. `output_tokens` already includes thinking. */
export const usageRow = (usage) => {
   const write1h = usage.cache_creation?.ephemeral_1h_input_tokens ?? 0;
   const writeAll = usage.cache_creation_input_tokens ?? 0;
   return {
      input: usage.input_tokens ?? 0,
      output: usage.output_tokens ?? 0,
      read: usage.cache_read_input_tokens ?? 0,
      write1h,
      write5m: Math.max(0, writeAll - write1h),
   };
};

const total = (row) => row.input + row.output + row.read + row.write1h + row.write5m;

/** Response cost in USD; a model without a known price (a local LLM) — `null`. */
export const usageCost = (model, row) => {
   const price = PRICES[model];
   if (!price) return null;
   const prompt = row.input + row.read + row.write1h + row.write5m;
   const factor = model === HAIKU_LONG.model && prompt > HAIKU_LONG.above ? HAIKU_LONG.factor : 1;
   return (
      (factor *
         (row.input * price.input +
            row.write5m * price.write5m +
            row.write1h * price.write1h +
            row.read * price.read +
            row.output * price.output)) /
      1e6
   );
};

/**
 * Sums transcript lines. One response is written as one line per content block and is sometimes
 * copied into several files: it is counted once by `message.id` + `requestId` (the larger usage).
 * The week is the line `timestamp`, the repo is the line `cwd` (a session can change folders).
 */
export const aggregate = (records, { from, to, tz, prefixes }) => {
   const best = new Map();
   for (const r of records) {
      if (r.type !== "assistant" || !r.message?.usage) continue;
      const model = r.message.model;
      if (!model || model === "<synthetic>") continue;
      if (!prefixes.some((p) => r.cwd === p || r.cwd?.startsWith(`${p}/`))) continue;
      const day = localDate(r.timestamp, tz);
      if (day < from || day > to) continue;
      const key = `${r.message.id}:${r.requestId ?? `${r.sessionId}:${r.timestamp}`}`;
      const row = usageRow(r.message.usage);
      const prev = best.get(key);
      if (!prev || total(row) > total(prev.row))
         best.set(key, {
            model,
            row,
            session: r.sessionId,
            agent: r.isSidechain ? r.agentId : null,
         });
   }
   const models = new Map();
   const sessions = new Set();
   const agents = new Set();
   for (const { model, row, session, agent } of best.values()) {
      const item = models.get(model) ?? {
         model,
         responses: 0,
         input: 0,
         output: 0,
         read: 0,
         write5m: 0,
         write1h: 0,
         usd: PRICES[model] ? 0 : null,
      };
      item.responses += 1;
      for (const k of ["input", "output", "read", "write5m", "write1h"]) item[k] += row[k];
      const cost = usageCost(model, row);
      if (cost !== null) item.usd += cost;
      models.set(model, item);
      if (session) sessions.add(session);
      if (agent) agents.add(`${session}:${agent}`);
   }
   return {
      models: [...models.values()].sort((a, b) => (b.usd ?? -1) - (a.usd ?? -1)),
      sessions: sessions.size,
      subagents: agents.size,
   };
};

/** Every `.jsonl` under `dir` (subagent folders too) modified after `since`. */
const jsonlFiles = (dir, since) => {
   const out = [];
   const walk = (path) => {
      let entries;
      try {
         entries = readdirSync(path, { withFileTypes: true });
      } catch {
         return;
      }
      for (const entry of entries) {
         const full = join(path, entry.name);
         if (entry.isDirectory()) walk(full);
         else if (entry.name.endsWith(".jsonl") && statSync(full).mtimeMs >= since) out.push(full);
      }
   };
   walk(dir);
   return out;
};

/** Claude Code usage on this machine: `dir` — usually `~/.claude/projects`. */
export const readClaudeUsage = async ({ dir, from, to, tz, prefixes }) => {
   // mtime is only a lower bound: older lines are dropped by their `timestamp`
   const since = Date.parse(`${from}T00:00:00Z`) - 86_400_000;
   const records = [];
   for (const file of jsonlFiles(dir, since)) {
      const lines = createInterface({ input: createReadStream(file), crlfDelay: Infinity });
      for await (const line of lines) {
         if (!line.includes('"usage"') || !line.includes('"assistant"')) continue;
         try {
            const r = JSON.parse(line);
            // Only the needed fields: message text is not kept in memory
            records.push({
               type: r.type,
               timestamp: r.timestamp,
               cwd: r.cwd,
               sessionId: r.sessionId,
               requestId: r.requestId,
               isSidechain: r.isSidechain,
               agentId: r.agentId,
               message: { id: r.message?.id, model: r.message?.model, usage: r.message?.usage },
            });
         } catch {
            // a half-written last line
         }
      }
   }
   return aggregate(records, { from, to, tz, prefixes });
};
