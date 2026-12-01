import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const workflow = Bun.YAML.parse(
  readFileSync(new URL("../.github/workflows/dependabot-auto-merge.yml", import.meta.url), "utf8"),
) as {
  on: string;
  jobs: Record<string, { steps: { uses?: string; run: string; env?: Record<string, string> }[] }>;
};
const steps = Object.values(workflow.jobs).flatMap((job) => job.steps);

/**
 * A merge armed with GITHUB_TOKEN starts no workflow run, so main would go
 * unchecked and a fix: bump unreleased (#171). The fallback keeps bumps merging
 * where the secret is empty.
 */
test("a Dependabot merge is armed with RELEASE_TOKEN, falling back to GITHUB_TOKEN", () => {
  const tokens = steps.flatMap((step) => step.env?.GH_TOKEN ?? []);
  expect(tokens).toEqual(["${{ secrets.RELEASE_TOKEN || secrets.GITHUB_TOKEN }}"]);
});

// An empty secret merges all the same and starts no run, which nobody would
// see. The last step turns this workflow red, after the merge is armed.
test.each([
  ["false", 1],
  ["true", 0],
])("with RELEASE_TOKEN present=%s the last step exits %i", (present, exitCode) => {
  const step = steps.at(-1);
  expect(step?.env).toEqual({ HAS_RELEASE_TOKEN: "${{ secrets.RELEASE_TOKEN != '' }}" });
  const result = Bun.spawnSync(["bash", "-e", "-c", step?.run ?? ""], {
    env: { ...process.env, HAS_RELEASE_TOKEN: present },
  });
  expect(result.exitCode).toBe(exitCode);
});

// The trigger decides which secret store is read, and it runs with the token in
// reach, so no step may check out or run anyone else's code.
test("the job holding the token runs on pull_request_target and uses no action", () => {
  expect(workflow.on).toBe("pull_request_target");
  expect(steps.filter((step) => step.uses)).toEqual([]);
});

// Either key would skip a step or hide its failure while the script still passed.
test("both steps always run and their failures count", () => {
  for (const part of [...Object.values(workflow.jobs), ...steps]) {
    expect(part).not.toHaveProperty("continue-on-error");
  }
  expect(steps.filter((step) => "if" in step)).toEqual([]);
});
