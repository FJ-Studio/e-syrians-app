import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const project = process.cwd();
const cli = path.join(project, "node_modules/@commitlint/cli/cli.js");
const config = path.join(project, "commitlint.config.js");
const releasedRef = "refs/remotes/origin/main";
const historicalMessage = "Disclose native verification purchases and refund options (#171)";

let repository: string;
let base: string;
let released: string;

function git(...args: string[]) {
  return execFileSync("git", args, {
    cwd: repository,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function commit(message: string) {
  git("commit", "--allow-empty", "-m", message);
  return git("rev-parse", "HEAD");
}

function lint({ head = git("rev-parse", "HEAD"), from = base, filterReleased = true } = {}) {
  return spawnSync(
    process.execPath,
    [
      cli,
      "--config",
      config,
      "--from",
      from,
      "--to",
      head,
      ...(filterReleased ? ["--git-log-args", `^${releasedRef}`] : []),
      "--verbose",
      "--color=false",
    ],
    { cwd: repository, encoding: "utf8" },
  );
}

beforeEach(() => {
  // All Git mutations stay in a disposable fixture, never the working repository.
  repository = mkdtempSync(path.join(tmpdir(), "web-commitlint-range-"));
  git("init", "--initial-branch=main");
  git("config", "user.name", "Fictional CI fixture");
  git("config", "user.email", "commitlint-fixture@example.test");
  git("config", "commit.gpgsign", "false");
  git("config", "core.hooksPath", path.join(repository, "fixture-hooks"));
  base = commit("chore: create fictional base");
  git("branch", "develop");
  released = commit(historicalMessage);
  git("update-ref", releasedRef, released);
  git("switch", "-c", "feature");
});

afterEach(() => {
  rmSync(repository, { recursive: true, force: true });
});

describe("PR commitlint range", () => {
  it("reproduces the stale-develop failure and lints the new feature commits without relinting released history", () => {
    const message = "fix(promises): retain fictional source labels";
    commit(message);
    const oldRange = lint({ filterReleased: false });
    expect(oldRange.status).not.toBe(0);
    expect(oldRange.stdout).toContain(historicalMessage);
    const result = lint();
    expect(result.status).toBe(0);
    expect(result.stdout).toContain(message);
    expect(result.stdout).not.toContain(historicalMessage);
  });

  it("still fails a new invalid commit, even when its message is identical to the released message", () => {
    commit(historicalMessage);
    const result = lint();
    expect(result.status).not.toBe(0);
    expect(result.stdout).toContain(historicalMessage);
    expect(result.stdout).toContain("type-empty");
  });

  it("checks unreleased commits introduced through merged side branches", () => {
    commit("feat(promises): add fictional tracker");
    git("switch", "-c", "side", base);
    const invalid = "An invalid new side-branch commit";
    commit(invalid);
    git("switch", "feature");
    git("merge", "--no-ff", "side", "-m", "chore: merge fictional side branch");
    const result = lint();
    expect(result.status).not.toBe(0);
    expect(result.stdout).toContain(invalid);
    expect(result.stdout).toContain("feat(promises): add fictional tracker");
    expect(result.stdout).not.toContain(historicalMessage);
  });

  it("keeps checking the feature when main has advanced without being merged into it", () => {
    const feature = commit("Invalid unreleased feature message");
    git("switch", "main");
    const latestRelease = commit("Another historical release message");
    git("update-ref", releasedRef, latestRelease);
    git("switch", "feature");
    const result = lint({ head: feature });
    expect(result.status).not.toBe(0);
    expect(result.stdout).toContain("Invalid unreleased feature message");
    expect(result.stdout).not.toContain("Another historical release message");
  });

  it("accepts a PR containing only already-released history", () => {
    const result = lint({ head: released });
    expect(result.status).toBe(0);
  });

  it("fails closed when the released main ref is unavailable", () => {
    commit("fix: new fictional change");
    git("update-ref", "-d", releasedRef);
    const result = lint();
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain(`bad revision '^${releasedRef}'`);
  });

  it("fails closed for missing base or head commits", () => {
    commit("fix: new fictional change");
    expect(lint({ from: "missing-base" }).status).not.toBe(0);
    expect(lint({ head: "missing-head" }).status).not.toBe(0);
  });

  it("wires the tested exclusion into the required CI job with full history and PR SHA inputs", () => {
    const workflow = readFileSync(path.join(project, ".github/workflows/quality.yml"), "utf8");
    const job = workflow.slice(workflow.indexOf("  commitlint:"));
    expect(job).toContain("fetch-depth: 0");
    expect(job).toContain("github.event.pull_request.base.ref == 'develop'");
    expect(job).toContain("PR_BASE_SHA: ${{ github.event.pull_request.base.sha }}");
    expect(job).toContain("PR_HEAD_SHA: ${{ github.event.pull_request.head.sha }}");
    expect(job).toContain("git rev-parse --verify 'refs/remotes/origin/main^{commit}'");
    expect(job).toContain('--from "$PR_BASE_SHA"');
    expect(job).toContain('--to "$PR_HEAD_SHA"');
    expect(job).toContain("--git-log-args '^refs/remotes/origin/main'");
    expect(job).not.toContain("continue-on-error");
  });
});
