import type { ScanResult } from "./types.js";

function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

export function formatText(result: ScanResult): string {
  const lines: string[] = [];
  lines.push(result.ok ? "envdript: environment contract is in sync" : "envdript: environment contract drift detected");
  lines.push(`Template: ${result.envFile}`);
  lines.push(`Scanned: ${plural(result.filesScanned, "file")}, ${plural(result.referenceCount, "reference")}`);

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
