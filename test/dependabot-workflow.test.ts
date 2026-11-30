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
 * unchecked and a fix: bump unreleased (#171). The fallback keeps bumps merging
 * where the secret is empty.
 */
test("a Dependabot merge is armed with RELEASE_TOKEN, falling back to GITHUB_TOKEN", () => {
  const tokens = steps.map((step) => step.env?.GH_TOKEN);
  expect(tokens).toEqual(["${{ secrets.RELEASE_TOKEN || secrets.GITHUB_TOKEN }}"]);
});

// The trigger decides which secret store is read, and it runs with the token in
// reach, so no step may check out or run anyone else's code.
test("the job holding the token runs on pull_request_target and uses no action", () => {
  expect(workflow.on).toBe("pull_request_target");
  expect(steps.filter((step) => step.uses)).toEqual([]);
});
