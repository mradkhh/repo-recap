import { execFileSync } from "node:child_process";

// Thin wrappers over `git` and `gh`. Read-only: the recap never writes to the repo.

/** Environment without `GIT_*` variables, so hooks or worktrees of the caller do not leak in. */
export const gitEnv = () =>
   Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")));

export const createGit = (cwd = process.cwd()) => {
   const run = (...args) =>
      execFileSync("git", args, {
         cwd,
         env: gitEnv(),
         encoding: "utf8",
         maxBuffer: 256 * 1024 * 1024,
         stdio: ["ignore", "pipe", "ignore"],
      }).trim();
   return {
      run,
      lines: (...args) =>
         run(...args)
            .split("\n")
            .filter(Boolean),
   };
};

/** `gh` call that returns parsed JSON. GraphQL partial errors still return their `data`. */
// A 5xx or a network blip from GitHub is retried; a long recap makes many requests
const TRANSIENT = /HTTP 5\d\d|ECONNRESET|ETIMEDOUT|EAI_AGAIN|timeout/i;

export const gh = (args, cwd = process.cwd(), tries = 3) => {
   let stdout;
   for (let attempt = 1; ; attempt += 1) {
      try {
         stdout = execFileSync("gh", args, {
            cwd,
            encoding: "utf8",
            maxBuffer: 256 * 1024 * 1024,
            stdio: ["ignore", "pipe", "pipe"],
         });
         break;
      } catch (error) {
         stdout = error.stdout;
         if (stdout?.trim().startsWith("{")) break;
         const message = String(error.stderr || error.message).trim();
         if (attempt < tries && TRANSIENT.test(message)) {
            Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2000 * attempt);
            continue;
         }
         throw new Error(`GitHub CLI failed: ${message}`);
      }
   }
   return stdout.trim() ? JSON.parse(stdout) : {};
};

/** `{ owner, name }` from the `origin` remote. */
export const repoFromRemote = (git) => {
   const match = git
      .run("remote", "get-url", "origin")
      .match(/github\.com[:/]([^/]+)\/(.+?)(?:\.git)?$/);
   if (!match) throw new Error("The origin remote is not a GitHub repository");
   return { owner: match[1], name: match[2] };
};

/** `origin/<default branch>`; falls back to `origin/main`. */
export const defaultRef = (git) => {
   try {
      return git.run("symbolic-ref", "--short", "refs/remotes/origin/HEAD");
   } catch {
      return "origin/main";
   }
};
