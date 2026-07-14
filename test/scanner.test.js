import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { extractReferences, scanProject } from "../dist/index.js";

const defaultOptions = (root) => ({
  root,
  envFile: ".env.example",
  ignore: [],
  exclude: [],
  extensions: [".js", ".ts"],
  failOn: ["missing", "unused", "duplicates"],
});

test("extractReferences supports Node, Vite, Deno, Bun, and destructuring syntax", () => {
  const source = `
const direct = process.env.DATABASE_URL;
const bracket = process.env["API_TOKEN"];
const vite = import.meta.env.VITE_ORIGIN;
const viteBracket = import.meta.env['VITE_FLAG'];
const deno = Deno.env.get("DENO_DEPLOYMENT_ID");
const bun = Bun.env.BUN_PORT;
const { REDIS_URL, QUEUE_NAME: queueName } = process.env;
`;

  const references = extractReferences(source, "src/config.ts");

  assert.deepEqual(
    references.map((reference) => reference.name),
    [
      "DATABASE_URL",
      "API_TOKEN",
      "VITE_ORIGIN",
      "VITE_FLAG",
      "DENO_DEPLOYMENT_ID",
      "BUN_PORT",
      "REDIS_URL",
      "QUEUE_NAME",
    ],
  );
  assert.equal(references[0].file, "src/config.ts");
  assert.equal(references[0].line, 2);
});

test("scanProject finds missing, unused, and duplicate variables", async (context) => {
  const root = await mkdtemp(path.join(tmpdir(), "envdript-scan-"));
  context.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, "src"));
  await writeFile(
    path.join(root, "src", "config.ts"),
    "export const url = process.env.DATABASE_URL;\nexport const token = process.env.API_TOKEN;\n",
  );
  await writeFile(
    path.join(root, ".env.example"),
    "DATABASE_URL=\nOLD_FLAG=\nOLD_FLAG=duplicate\n",
  );

  const result = await scanProject(defaultOptions(root));

  assert.equal(result.ok, false);
  assert.equal(result.filesScanned, 1);
  assert.deepEqual(result.missing.map((entry) => entry.name), ["API_TOKEN"]);
  assert.deepEqual(result.unused.map((entry) => entry.name), ["OLD_FLAG"]);
  assert.deepEqual(result.duplicates, [{ name: "OLD_FLAG", lines: [2, 3] }]);
  assert.deepEqual(result.failedFindings, ["missing", "unused", "duplicates"]);
});

test("scanProject applies wildcard ignores, exclusions, and failOn configuration", async (context) => {
  const root = await mkdtemp(path.join(tmpdir(), "envdript-config-"));
  context.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, "src"));
  await mkdir(path.join(root, "generated"));
  await writeFile(
    path.join(root, "src", "config.js"),
    "console.log(process.env.PUBLIC_URL, process.env.VITE_INTERNAL_FLAG);\n",
  );
  await writeFile(path.join(root, "generated", "ignored.js"), "console.log(process.env.GENERATED_SECRET);\n");
  await writeFile(path.join(root, ".env.example"), "PUBLIC_URL=\nLEGACY_FLAG=\n");

  const result = await scanProject({
    ...defaultOptions(root),
    ignore: ["VITE_INTERNAL_*"],
    exclude: ["generated/"],
    failOn: ["missing"],
  });

  assert.equal(result.ok, true);
  assert.deepEqual(result.missing, []);
  assert.deepEqual(result.unused.map((entry) => entry.name), ["LEGACY_FLAG"]);
});
