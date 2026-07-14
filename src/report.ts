import type { ScanResult } from "./types.js";
import { VERSION } from "./version.js";

function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

export function formatText(result: ScanResult): string {
  const lines: string[] = [];
  lines.push(result.ok ? "envdript: environment contract is in sync" : "envdript: environment contract drift detected");
  lines.push(`Template: ${result.envFile}`);
  lines.push(`Scanned: ${plural(result.filesScanned, "file")}, ${plural(result.referenceCount, "reference")}`);

  if (result.fixed.length > 0) {
    lines.push("", "Added to template:");
    for (const name of result.fixed) {
      lines.push(`  ${name}`);
    }
  }

  if (result.missing.length > 0) {
    lines.push("", "Missing from template:");
    for (const entry of result.missing) {
      lines.push(`  ${entry.name}`);
      for (const reference of entry.references) {
        lines.push(`    ${reference.file}:${reference.line}:${reference.column} (${reference.syntax})`);
      }
    }
  }

  if (result.unused.length > 0) {
    lines.push("", "Documented but unused:");
    for (const entry of result.unused) {
      lines.push(`  ${entry.name}  ${result.envFile}:${entry.line}`);
    }
  }

  if (result.duplicates.length > 0) {
    lines.push("", "Duplicated in template:");
    for (const entry of result.duplicates) {
      lines.push(`  ${entry.name}  lines ${entry.lines.join(", ")}`);
    }
  }

  const findingCount = result.missing.length + result.unused.length + result.duplicates.length;
  if (findingCount === 0) {
    lines.push("", "No drift found.");
  } else if (result.ok) {
    lines.push("", `${plural(findingCount, "finding")} reported; configuration does not fail on them.`);
  } else {
    lines.push("", `${plural(findingCount, "finding")} found. Failing on: ${result.failedFindings.join(", ")}.`);
  }

  return `${lines.join("\n")}\n`;
}

export function formatJson(result: ScanResult): string {
  return `${JSON.stringify(
    {
      schemaVersion: 1,
      ...result,
    },
    null,
    2,
  )}\n`;
}

interface SarifResult {
  ruleId: string;
  level: "error" | "warning";
  message: { text: string };
  locations: Array<{
    physicalLocation: {
      artifactLocation: { uri: string };
      region: { startLine: number; startColumn?: number };
    };
  }>;
}

function sarifLocation(
  uri: string,
  line: number,
  column?: number,
): SarifResult["locations"][number] {
  return {
    physicalLocation: {
      artifactLocation: { uri },
      region: column === undefined ? { startLine: line } : { startLine: line, startColumn: column },
    },
  };
}

export function formatSarif(result: ScanResult): string {
  const results: SarifResult[] = [];
  for (const entry of result.missing) {
    for (const reference of entry.references) {
      results.push({
        ruleId: "envdript/missing",
        level: result.failedFindings.includes("missing") ? "error" : "warning",
        message: { text: `${entry.name} is used but missing from ${result.envFile}.` },
        locations: [sarifLocation(reference.file, reference.line, reference.column)],
      });
    }
  }
  for (const entry of result.unused) {
    results.push({
      ruleId: "envdript/unused",
      level: result.failedFindings.includes("unused") ? "error" : "warning",
      message: { text: `${entry.name} is documented but not used in scanned source files.` },
      locations: [sarifLocation(result.envFile, entry.line)],
    });
  }
  for (const entry of result.duplicates) {
    results.push({
      ruleId: "envdript/duplicate",
      level: result.failedFindings.includes("duplicates") ? "error" : "warning",
      message: { text: `${entry.name} is declared more than once in ${result.envFile}.` },
      locations: entry.lines.slice(1).map((line) => sarifLocation(result.envFile, line)),
    });
  }

  return `${JSON.stringify(
    {
      $schema: "https://json.schemastore.org/sarif-2.1.0.json",
      version: "2.1.0",
      runs: [
        {
          tool: {
            driver: {
              name: "envdript",
              version: VERSION,
              informationUri: "https://github.com/robyroro/envdript",
              rules: [
                {
                  id: "envdript/missing",
                  shortDescription: { text: "Environment variable is missing from the template" },
                },
                {
                  id: "envdript/unused",
                  shortDescription: { text: "Template variable is unused" },
                },
                {
                  id: "envdript/duplicate",
                  shortDescription: { text: "Template variable is duplicated" },
                },
              ],
            },
          },
          results,
        },
      ],
    },
    null,
    2,
  )}\n`;
}
