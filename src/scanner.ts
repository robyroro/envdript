import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { parseEnvFile } from "./env-file.js";
import type {
  EnvReference,
  FindingKind,
  ReferenceSyntax,
  ScanOptions,
  ScanResult,
} from "./types.js";

const DEFAULT_EXCLUDED_DIRECTORIES = new Set([
  ".git",
  ".next",
  ".nuxt",
  ".output",
  ".turbo",
  "build",
  "coverage",
  "dist",
  "node_modules",
  "vendor",
]);

const REFERENCE_PATTERNS: ReadonlyArray<{ syntax: ReferenceSyntax; expression: RegExp }> = [
  { syntax: "process.env", expression: /\bprocess\.env\.([A-Za-z_][A-Za-z0-9_]*)/gu },
  {
    syntax: "process.env",
    expression: /\bprocess\.env\s*\[\s*["']([A-Za-z_][A-Za-z0-9_]*)["']\s*\]/gu,
  },
  { syntax: "import.meta.env", expression: /\bimport\.meta\.env\.([A-Za-z_][A-Za-z0-9_]*)/gu },
  {
    syntax: "import.meta.env",
    expression: /\bimport\.meta\.env\s*\[\s*["']([A-Za-z_][A-Za-z0-9_]*)["']\s*\]/gu,
  },
  { syntax: "Deno.env.get", expression: /\bDeno\.env\.get\(\s*["']([A-Za-z_][A-Za-z0-9_]*)["']\s*\)/gu },
  { syntax: "Bun.env", expression: /\bBun\.env\.([A-Za-z_][A-Za-z0-9_]*)/gu },
  {
    syntax: "Bun.env",
    expression: /\bBun\.env\s*\[\s*["']([A-Za-z_][A-Za-z0-9_]*)["']\s*\]/gu,
  },
];

const PYTHON_REFERENCE_PATTERNS: ReadonlyArray<{
  syntax: ReferenceSyntax;
  expression: RegExp;
}> = [
  {
    syntax: "os.environ",
    expression: /\bos\.environ\s*\[\s*["']([A-Za-z_][A-Za-z0-9_]*)["']\s*\]/gu,
  },
  {
    syntax: "os.environ",
    expression: /\bos\.environ\.get\(\s*["']([A-Za-z_][A-Za-z0-9_]*)["']/gu,
  },
  {
    syntax: "os.getenv",
    expression: /\bos\.getenv\(\s*["']([A-Za-z_][A-Za-z0-9_]*)["']/gu,
  },
  {
    syntax: "environ",
    expression: /(?<![.\w])environ\s*\[\s*["']([A-Za-z_][A-Za-z0-9_]*)["']\s*\]/gu,
  },
  {
    syntax: "environ",
    expression: /(?<![.\w])environ\.get\(\s*["']([A-Za-z_][A-Za-z0-9_]*)["']/gu,
  },
];

function normalizeRelative(filePath: string): string {
  return filePath.split(path.sep).join("/");
}

function wildcardPattern(pattern: string): RegExp {
  const escaped = pattern
    .split("*")
    .map((part) => part.replace(/[|\\{}()[\]^$+?.]/gu, "\\$&"))
    .join(".*");
  return new RegExp(`^${escaped}$`, "u");
}

function matchesAny(value: string, patterns: string[]): boolean {
  return patterns.some((pattern) => wildcardPattern(normalizeRelative(pattern)).test(value));
}

function locationAt(content: string, offset: number): { line: number; column: number } {
  let line = 1;
  let lastLineStart = 0;
  for (let index = 0; index < offset; index += 1) {
    if (content.charCodeAt(index) === 10) {
      line += 1;
      lastLineStart = index + 1;
    }
  }
  return { line, column: offset - lastLineStart + 1 };
}

function collectDestructuredReferences(content: string, file: string): EnvReference[] {
  const references: EnvReference[] = [];
  const destructuring = /\b(?:const|let|var)\s*\{([^}]+)\}\s*=\s*process\.env\b/gu;

  for (const match of content.matchAll(destructuring)) {
    const body = match[1];
    if (body === undefined || match.index === undefined) {
      continue;
    }
    const bodyOffset = match.index + match[0].indexOf(body);
    let segmentOffset = 0;

    for (const segment of body.split(",")) {
      const property = /^\s*([A-Za-z_][A-Za-z0-9_]*)\b/u.exec(segment);
      if (property?.[1] && !segment.trimStart().startsWith("...")) {
        const nameOffset = bodyOffset + segmentOffset + segment.indexOf(property[1]);
        references.push({
          name: property[1],
          file,
          ...locationAt(content, nameOffset),
          syntax: "process.env",
        });
      }
      segmentOffset += segment.length + 1;
    }
  }

  return references;
}

export function extractReferences(content: string, file: string): EnvReference[] {
  const references: EnvReference[] = [];

  if (path.extname(file).toLowerCase() === ".py") {
    for (const pattern of PYTHON_REFERENCE_PATTERNS) {
      for (const match of content.matchAll(pattern.expression)) {
        const name = match[1];
        if (!name || match.index === undefined) {
          continue;
        }
        const nameOffset = match.index + match[0].indexOf(name);
        references.push({
          name,
          file,
          ...locationAt(content, nameOffset),
          syntax: pattern.syntax,
        });
      }
    }
    return references.sort(
      (a, b) => a.line - b.line || a.column - b.column || a.name.localeCompare(b.name),
    );
  }

  for (const pattern of REFERENCE_PATTERNS) {
    for (const match of content.matchAll(pattern.expression)) {
      const name = match[1];
      if (!name || match.index === undefined) {
        continue;
      }
      const nameOffset = match.index + match[0].indexOf(name);
      references.push({
        name,
        file,
        ...locationAt(content, nameOffset),
        syntax: pattern.syntax,
      });
    }
  }

  references.push(...collectDestructuredReferences(content, file));
  return references.sort(
    (a, b) => a.line - b.line || a.column - b.column || a.name.localeCompare(b.name),
  );
}

async function sourceFiles(options: ScanOptions): Promise<string[]> {
  const files: string[] = [];
  const extensions = new Set(options.extensions.map((extension) => extension.toLowerCase()));

  async function visit(directory: string): Promise<void> {
    const entries = await readdir(directory, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      const absolute = path.join(directory, entry.name);
      const relative = normalizeRelative(path.relative(options.root, absolute));

      if (entry.isDirectory()) {
        if (
          DEFAULT_EXCLUDED_DIRECTORIES.has(entry.name) ||
          matchesAny(relative, options.exclude) ||
          matchesAny(`${relative}/`, options.exclude)
        ) {
          continue;
        }
        await visit(absolute);
        continue;
      }

      if (
        entry.isFile() &&
        extensions.has(path.extname(entry.name).toLowerCase()) &&
        !matchesAny(relative, options.exclude)
      ) {
        files.push(absolute);
      }
    }
  }

  await visit(options.root);
  return files;
}

function shouldIgnore(name: string, patterns: string[]): boolean {
  return matchesAny(name, patterns);
}

export async function scanProject(options: ScanOptions): Promise<ScanResult> {
  const envPath = path.resolve(options.root, options.envFile);
  const parsedEnv = await parseEnvFile(envPath);
  const files = await sourceFiles(options);
  const references: EnvReference[] = [];

  for (const absolute of files) {
    const content = await readFile(absolute, "utf8");
    const relative = normalizeRelative(path.relative(options.root, absolute));
    references.push(...extractReferences(content, relative));
  }

  const documented = new Set(
    parsedEnv.entries
      .map((entry) => entry.name)
      .filter((name) => !shouldIgnore(name, options.ignore)),
  );
  const referencesByName = new Map<string, EnvReference[]>();
  for (const reference of references) {
    if (shouldIgnore(reference.name, options.ignore)) {
      continue;
    }
    const existing = referencesByName.get(reference.name) ?? [];
    existing.push(reference);
    referencesByName.set(reference.name, existing);
  }

  const missing = [...referencesByName.entries()]
    .filter(([name]) => !documented.has(name))
    .map(([name, variableReferences]) => ({ name, references: variableReferences }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const used = new Set(referencesByName.keys());
  const unused = parsedEnv.entries
    .filter((entry, index, entries) => entries.findIndex((item) => item.name === entry.name) === index)
    .filter((entry) => !shouldIgnore(entry.name, options.ignore) && !used.has(entry.name))
    .sort((a, b) => a.name.localeCompare(b.name));

  const duplicates = parsedEnv.duplicates.filter(
    (entry) => !shouldIgnore(entry.name, options.ignore),
  );
  const presentFindings: FindingKind[] = [];
  if (missing.length > 0) presentFindings.push("missing");
  if (unused.length > 0) presentFindings.push("unused");
  if (duplicates.length > 0) presentFindings.push("duplicates");
  const failedFindings = presentFindings.filter((kind) => options.failOn.includes(kind));

  return {
    root: options.root,
    envFile: normalizeRelative(path.relative(options.root, envPath)),
    filesScanned: files.length,
    referenceCount: references.length,
    missing,
    unused,
    duplicates,
    fixed: [],
    failedFindings,
    ok: failedFindings.length === 0,
  };
}
