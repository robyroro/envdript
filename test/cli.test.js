import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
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

test("run emits SARIF with source locations for GitHub code scanning", async (context) => {
  const root = await mkdtemp(path.join(tmpdir(), "envdript-cli-sarif-"));
  context.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(path.join(root, "settings.py"), "import os\nkey = os.getenv(\"SERVICE_KEY\")\n");
  await writeFile(path.join(root, ".env.example"), "");
  const stdout = outputBuffer();
  const stderr = outputBuffer();

  const code = await run(["--root", root, "--format", "sarif"], {
    stdout: stdout.stream,
    stderr: stderr.stream,
  });

  const sarif = JSON.parse(stdout.value());
  const result = sarif.runs[0].results[0];
  assert.equal(code, 1);
  assert.equal(stderr.value(), "");
  assert.equal(sarif.version, "2.1.0");
  assert.equal(sarif.runs[0].tool.driver.version, "0.2.0");
  assert.equal(result.ruleId, "envdript/missing");
  assert.equal(result.locations[0].physicalLocation.artifactLocation.uri, "settings.py");
  assert.equal(result.locations[0].physicalLocation.region.startLine, 2);
});

test("--fix appends missing placeholders and is idempotent", async (context) => {
  const root = await mkdtemp(path.join(tmpdir(), "envdript-cli-fix-"));
  context.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(
    path.join(root, "app.js"),
    "console.log(process.env.EXISTING, process.env.ZEBRA_KEY, process.env.API_KEY);\n",
  );
  const envFile = path.join(root, ".env.example");
  await writeFile(envFile, "# Existing configuration\r\nEXISTING=kept\r\n");
  const firstStdout = outputBuffer();
  const firstStderr = outputBuffer();

  const firstCode = await run(["--root", root, "--fix", "--format", "json"], {
    stdout: firstStdout.stream,
    stderr: firstStderr.stream,
  });

  const firstReport = JSON.parse(firstStdout.value());
  const firstContent = await readFile(envFile, "utf8");
  assert.equal(firstCode, 0);
  assert.equal(firstStderr.value(), "");
  assert.deepEqual(firstReport.fixed, ["API_KEY", "ZEBRA_KEY"]);
  assert.match(firstContent, /EXISTING=kept\r\n\r\n# Added by envdript\r\nAPI_KEY=\r\nZEBRA_KEY=\r\n$/u);

  const secondStdout = outputBuffer();
  const secondCode = await run(["--root", root, "--fix", "--format", "json"], {
    stdout: secondStdout.stream,
    stderr: outputBuffer().stream,
  });
  const secondContent = await readFile(envFile, "utf8");
  assert.equal(secondCode, 0);
  assert.deepEqual(JSON.parse(secondStdout.value()).fixed, []);
  assert.equal(secondContent, firstContent);
});
