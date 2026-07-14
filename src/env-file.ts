import { readFile } from "node:fs/promises";
import type { DuplicateEntry, EnvEntry } from "./types.js";

export interface ParsedEnvFile {
  entries: EnvEntry[];
  duplicates: DuplicateEntry[];
}

export async function parseEnvFile(filePath: string): Promise<ParsedEnvFile> {
  const content = await readFile(filePath, "utf8");
  const entries: EnvEntry[] = [];
  const linesByName = new Map<string, number[]>();

  for (const [index, rawLine] of content.replace(/^\uFEFF/, "").split(/\r?\n/u).entries()) {
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(rawLine);
    if (!match?.[1]) {
      continue;
    }

    const line = index + 1;
    const name = match[1];
    entries.push({ name, line });
    const existing = linesByName.get(name) ?? [];
    existing.push(line);
    linesByName.set(name, existing);
  }

  const duplicates = [...linesByName.entries()]
    .filter(([, lines]) => lines.length > 1)
    .map(([name, lines]) => ({ name, lines }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return { entries, duplicates };
}
