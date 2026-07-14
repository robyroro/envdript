import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { run } from "../dist/index.js";

function outputBuffer() {
  let value = "";
  return {
    stream: { write(chunk) { value += String(chunk); return true; } },
    value: () => value,
  };
}

test("run emits machine-readable JSON and returns 1 for configured drift", async (context) => {
  const root = await mkdtemp(path.join(tmpdir(), "envdript-cli-"));
  context.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, "src"));
  await writeFile(path.join(root, "src", "index.js"), "console.log(process.env.REQUIRED_TOKEN);\n");
  await writeFile(path.join(root, ".env.example"), "");
  const stdout = outputBuffer();
  const stderr = outputBuffer();

  const code = await run(["--root", root, "--format", "json"], {
    stdout: stdout.stream,
    stderr: stderr.stream,
  });

  const report = JSON.parse(stdout.value());
  assert.equal(code, 1);
  assert.equal(stderr.value(), "");
  assert.equal(report.schemaVersion, 1);
  assert.equal(report.missing[0].name, "REQUIRED_TOKEN");
});

test("run loads .envdript.json and accepts repeatable CLI ignores", async (context) => {
  const root = await mkdtemp(path.join(tmpdir(), "envdript-cli-config-"));
  context.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(
    path.join(root, "app.js"),
    "console.log(process.env.NODE_ENV, process.env.CI, process.env.DATABASE_URL);\n",
  );
  await writeFile(path.join(root, ".env.example"), "DATABASE_URL=\nUNUSED_BUT_ALLOWED=\n");
  await writeFile(
    path.join(root, ".envdript.json"),
    JSON.stringify({ ignore: ["NODE_ENV"], failOn: ["missing"] }),
  );
  const stdout = outputBuffer();
  const stderr = outputBuffer();

  const code = await run(["--root", root, "--ignore", "CI"], {
    stdout: stdout.stream,
    stderr: stderr.stream,
  });

  assert.equal(code, 0);
  assert.equal(stderr.value(), "");
  assert.match(stdout.value(), /configuration does not fail on them/u);
});

test("run returns 2 with a concise error when the template is missing", async (context) => {
  const root = await mkdtemp(path.join(tmpdir(), "envdript-cli-error-"));
  context.after(() => rm(root, { recursive: true, force: true }));
  const stdout = outputBuffer();
  const stderr = outputBuffer();

  const code = await run(["--root", root], {
    stdout: stdout.stream,
    stderr: stderr.stream,
  });

  assert.equal(code, 2);
  assert.equal(stdout.value(), "");
  assert.match(stderr.value(), /^envdript:/u);
});
