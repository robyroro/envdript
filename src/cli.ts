import path from "node:path";
import { loadConfig } from "./config.js";
import { fixMissingVariables } from "./fix.js";
import { formatJson, formatSarif, formatText } from "./report.js";
import { scanProject } from "./scanner.js";
import type { FindingKind, ScanOptions } from "./types.js";
import { VERSION } from "./version.js";

const DEFAULT_EXTENSIONS = [".js", ".jsx", ".mjs", ".cjs", ".ts", ".tsx", ".mts", ".cts", ".py"];
const DEFAULT_FAIL_ON: FindingKind[] = ["missing", "unused", "duplicates"];

const HELP = `envdript ${VERSION}

Detect drift between environment variables used in source code and a template.

Usage:
  envdript [check] [options]

Options:
  -r, --root <directory>  Project root (default: current directory)
  -e, --env-file <path>   Template relative to the root (default: .env.example)
  -c, --config <path>     Configuration relative to the root (default: .envdript.json)
  -i, --ignore <pattern>  Ignore a variable; * wildcards are supported (repeatable)
  -f, --format <format>   text, json, or sarif (default: text)
      --fix               Append missing names to the template with empty values
  -h, --help              Show help
  -v, --version           Show version

Exit codes:
  0  No configured failures
  1  Drift found
  2  Usage, configuration, or file error
`;

interface ParsedArguments {
  root: string;
  configPath?: string;
  envFile?: string;
  ignore: string[];
  format: "text" | "json" | "sarif";
  fix: boolean;
  help: boolean;
  version: boolean;
}

function optionValue(args: string[], index: number, option: string): string {
  const value = args[index + 1];
  if (!value || value.startsWith("-")) {
    throw new Error(`Option ${option} requires a value.`);
  }
  return value;
}

function parseArguments(argv: string[], cwd: string): ParsedArguments {
  const parsed: ParsedArguments = {
    root: cwd,
    ignore: [],
    format: "text",
    fix: false,
    help: false,
    version: false,
  };
  const args = argv[0] === "check" ? argv.slice(1) : argv;

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === "-h" || argument === "--help") {
      parsed.help = true;
    } else if (argument === "-v" || argument === "--version") {
      parsed.version = true;
    } else if (argument === "-r" || argument === "--root") {
      parsed.root = path.resolve(cwd, optionValue(args, index, argument));
      index += 1;
    } else if (argument === "-e" || argument === "--env-file") {
      parsed.envFile = optionValue(args, index, argument);
      index += 1;
    } else if (argument === "-c" || argument === "--config") {
      parsed.configPath = optionValue(args, index, argument);
      index += 1;
    } else if (argument === "-i" || argument === "--ignore") {
      parsed.ignore.push(optionValue(args, index, argument));
      index += 1;
    } else if (argument === "-f" || argument === "--format") {
      const value = optionValue(args, index, argument);
      if (value !== "text" && value !== "json" && value !== "sarif") {
        throw new Error('Option --format must be "text", "json", or "sarif".');
      }
      parsed.format = value;
      index += 1;
    } else if (argument === "--fix") {
      parsed.fix = true;
    } else {
      throw new Error(`Unknown argument: ${argument ?? ""}`);
    }
  }

  return parsed;
}

export interface RunEnvironment {
  cwd?: string;
  stdout?: Pick<NodeJS.WriteStream, "write">;
  stderr?: Pick<NodeJS.WriteStream, "write">;
}

export async function run(argv: string[], environment: RunEnvironment = {}): Promise<number> {
  const cwd = path.resolve(environment.cwd ?? process.cwd());
  const stdout = environment.stdout ?? process.stdout;
  const stderr = environment.stderr ?? process.stderr;

  try {
    const args = parseArguments(argv, cwd);
    if (args.help) {
      stdout.write(HELP);
      return 0;
    }
    if (args.version) {
      stdout.write(`${VERSION}\n`);
      return 0;
    }

    const config = await loadConfig(args.root, args.configPath);
    const options: ScanOptions = {
      root: args.root,
      envFile: args.envFile ?? config.envFile ?? ".env.example",
      ignore: [...(config.ignore ?? []), ...args.ignore],
      exclude: config.exclude ?? [],
      extensions: config.extensions ?? DEFAULT_EXTENSIONS,
      failOn: config.failOn ?? DEFAULT_FAIL_ON,
    };
    let result = await scanProject(options);
    if (args.fix && result.missing.length > 0) {
      const fixed = await fixMissingVariables(
        path.resolve(options.root, options.envFile),
        result.missing.map((entry) => entry.name),
      );
      result = { ...(await scanProject(options)), fixed };
    }

    const report =
      args.format === "json"
        ? formatJson(result)
        : args.format === "sarif"
          ? formatSarif(result)
          : formatText(result);
    stdout.write(report);
    return result.ok ? 0 : 1;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    stderr.write(`envdript: ${message}\n`);
    return 2;
  }
}
