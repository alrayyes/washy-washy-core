import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const workflow = Bun.YAML.parse(
  readFileSync(new URL("../.github/workflows/dependabot-auto-merge.yml", import.meta.url), "utf8"),
) as {
  on: string;
  jobs: Record<string, { steps: { uses?: string; env?: Record<string, string> }[] }>;
};
const steps = Object.values(workflow.jobs).flatMap((job) => job.steps);

/**
 * A merge armed with GITHUB_TOKEN starts no workflow run, so main would go
 * unchecked and a fix: bump unreleased (#171, #184). With no fallback, gh fails on
 * an empty secret and nothing merges.
 */
test("a Dependabot merge is armed with RELEASE_TOKEN and no fallback", () => {
  const tokens = steps.flatMap((step) => step.env?.GH_TOKEN ?? []);
  expect(tokens).toEqual(["${{ secrets.RELEASE_TOKEN }}"]);
});

// The trigger decides which secret store is read, and it runs with the token in
// reach, so no step may check out or run anyone else's code.
test("the job holding the token runs on pull_request_target and uses no action", () => {
  expect(workflow.on).toBe("pull_request_target");
  expect(steps.filter((step) => step.uses)).toEqual([]);
});

// Either key would skip the merge or hide that it failed.
test("no step is skipped and its failure counts", () => {
  for (const part of [...Object.values(workflow.jobs), ...steps]) {
    expect(part).not.toHaveProperty("continue-on-error");
  }
  expect(steps.filter((step) => "if" in step)).toEqual([]);
});
