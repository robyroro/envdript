export type ReferenceSyntax =
  | "process.env"
  | "import.meta.env"
  | "Deno.env.get"
  | "Bun.env"
  | "os.environ"
  | "os.getenv"
  | "environ";

export interface EnvReference {
  name: string;
  file: string;
  line: number;
  column: number;
  syntax: ReferenceSyntax;
}

export interface EnvEntry {
  name: string;
  line: number;
}

export interface DuplicateEntry {
  name: string;
  lines: number[];
}

export interface MissingEntry {
  name: string;
  references: EnvReference[];
}

export type FindingKind = "missing" | "unused" | "duplicates";

export interface EnvdriptConfig {
  envFile?: string;
  ignore?: string[];
  exclude?: string[];
  extensions?: string[];
  failOn?: FindingKind[];
}

export interface ScanOptions {
  root: string;
  envFile: string;
  ignore: string[];
  exclude: string[];
  extensions: string[];
  failOn: FindingKind[];
}

export interface ScanResult {
  root: string;
  envFile: string;
  filesScanned: number;
  referenceCount: number;
  missing: MissingEntry[];
  unused: EnvEntry[];
  duplicates: DuplicateEntry[];
  fixed: string[];
  failedFindings: FindingKind[];
  ok: boolean;
}
