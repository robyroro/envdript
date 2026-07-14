export { run } from "./cli.js";
export { parseEnvFile } from "./env-file.js";
export { fixMissingVariables } from "./fix.js";
export { formatJson, formatSarif, formatText } from "./report.js";
export { extractReferences, scanProject } from "./scanner.js";
export { VERSION } from "./version.js";
export type {
  DuplicateEntry,
  EnvdriptConfig,
  EnvEntry,
  EnvReference,
  FindingKind,
  MissingEntry,
  ReferenceSyntax,
  ScanOptions,
  ScanResult,
} from "./types.js";
