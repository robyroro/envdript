import { readFile } from "node:fs/promises";
import path from "node:path";
import type { EnvdriptConfig, FindingKind } from "./types.js";

const FINDING_KINDS = new Set<FindingKind>(["missing", "unused", "duplicates"]);

function assertStringArray(value: unknown, key: string): asserts value is string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    throw new Error(`Configuration property "${key}" must be an array of strings.`);
  }
}

export async function loadConfig(root: string, configPath?: string): Promise<EnvdriptConfig> {
  const resolved = path.resolve(root, configPath ?? ".envdript.json");
  let source: string;

  try {
    source = await readFile(resolved, "utf8");
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT" && configPath === undefined) {
      return {};
    }
    throw new Error(`Could not read configuration at ${resolved}.`);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(source);
  } catch {
    throw new Error(`Configuration at ${resolved} is not valid JSON.`);
  }

  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Configuration must be a JSON object.");
  }

  const config = parsed as Record<string, unknown>;
  const knownKeys = new Set(["envFile", "ignore", "exclude", "extensions", "failOn"]);
  const unknownKey = Object.keys(config).find((key) => !knownKeys.has(key));
  if (unknownKey) {
    throw new Error(`Unknown configuration property "${unknownKey}".`);
  }

  if (config.envFile !== undefined && typeof config.envFile !== "string") {
    throw new Error('Configuration property "envFile" must be a string.');
  }
  for (const key of ["ignore", "exclude", "extensions"] as const) {
    if (config[key] !== undefined) {
      assertStringArray(config[key], key);
    }
  }
  if (config.failOn !== undefined) {
    assertStringArray(config.failOn, "failOn");
    if (config.failOn.some((item) => !FINDING_KINDS.has(item as FindingKind))) {
      throw new Error('Configuration property "failOn" only accepts missing, unused, and duplicates.');
    }
  }

  return config as EnvdriptConfig;
}
