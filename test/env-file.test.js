import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { parseEnvFile } from "../dist/index.js";

test("parseEnvFile accepts common dotenv declarations and reports duplicates", async (context) => {
  const root = await mkdtemp(path.join(tmpdir(), "envdript-env-"));
  context.after(() => rm(root, { recursive: true, force: true }));
  const envFile = path.join(root, ".env.example");
  await writeFile(
    envFile,
    ["# application", "DATABASE_URL=", "export API_TOKEN=placeholder", "", "DATABASE_URL=again"].join("\n"),
  );

  const parsed = await parseEnvFile(envFile);

  assert.deepEqual(parsed.entries, [
    { name: "DATABASE_URL", line: 2 },
    { name: "API_TOKEN", line: 3 },
    { name: "DATABASE_URL", line: 5 },
  ]);
  assert.deepEqual(parsed.duplicates, [{ name: "DATABASE_URL", lines: [2, 5] }]);
});
