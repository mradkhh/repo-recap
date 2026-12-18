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
export const gh = (args, cwd = process.cwd()) => {
   let stdout;
   try {
      stdout = execFileSync("gh", args, {
         cwd,
         encoding: "utf8",
         maxBuffer: 256 * 1024 * 1024,
         stdio: ["ignore", "pipe", "pipe"],
      });
   } catch (error) {
      stdout = error.stdout;
      if (!stdout?.trim().startsWith("{"))
         throw new Error(`GitHub CLI failed: ${String(error.stderr || error.message).trim()}`);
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
