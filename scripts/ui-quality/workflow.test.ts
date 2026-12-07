import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

it("runs every Playwright project and every shard in CI", () => {
  const config = read("playwright.config.ts");
  const workflow = read(".github/workflows/ui-quality.yml");
  const projects = [...config.matchAll(/name: "([a-z-]+)"/gu)].map((match) => match[1]);
  expect(projects.length).toBeGreaterThan(0);
  const groups = [...workflow.matchAll(/- \{ group: \S+, args: (.+) \}/gu)].map((match) =>
    match[1]!.split(" "),
  );
  for (const project of projects) {
    const shards = groups
      .filter((args) => args.includes(`--project=${project}`))
      .map((args) => args.find((arg) => arg.startsWith("--shard="))?.slice(8) ?? "1/1");
    const total = Number(shards[0]?.split("/")[1] ?? 1);
    expect(shards, project).toEqual(
      Array.from({ length: total }, (_, index) => `${index + 1}/${total}`),
    );
  }
});
