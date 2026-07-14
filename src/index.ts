export { run } from "./cli.js";
export { parseEnvFile } from "./env-file.js";
export { extractReferences, scanProject } from "./scanner.js";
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
