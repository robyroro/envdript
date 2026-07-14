# envdript

`envdript` catches configuration drift between environment variables used in JavaScript, TypeScript, and Python source code and the variables documented in `.env.example`.

It reads source files without executing them, works without a network connection, and returns a nonzero exit code when it finds drift.

```text
$ envdript
envdript: environment contract drift detected
Template: .env.example
Scanned: 8 files, 3 references

Missing from template:
  STRIPE_SECRET
    src/payments.ts:12:28 (process.env)

Documented but unused:
  OLD_API_URL  .env.example:9

2 findings found. Failing on: missing, unused.
```

## Install

The package is not published yet. To try it from a local checkout:

```sh
npm install
npm run build
npm link
envdript
```

After the first npm release:

```sh
npm install --save-dev envdript
npx envdript
```

Node.js 20 or newer is required.

## Usage

Run it from the project root:

```sh
envdript
```

Select another template or request JSON output:

```sh
envdript --env-file config/.env.production.example
envdript --format json
```

Generate a SARIF report for GitHub code scanning:

```sh
envdript --format sarif > envdript.sarif
```

Ignore variables that are supplied by the runtime:

```sh
envdript --ignore NODE_ENV --ignore "VERCEL_*"
```

Use the exit code in CI:

```yaml
- name: Check environment contract
  run: npx envdript
```

Exit code `0` means no configured failures, `1` means drift was found, and `2` means the command or configuration could not be read.

## Safe fixes

Append missing variable names to the selected template:

```sh
envdript --fix
```

The command adds alphabetized, empty placeholders under an `# Added by envdript` heading. It preserves existing content and values, never removes unused entries, and produces no changes when the template is already synchronized.

## Supported source syntax

JavaScript and TypeScript:

```js
process.env.DATABASE_URL
process.env["DATABASE_URL"]
import.meta.env.VITE_API_URL
Deno.env.get("DEPLOYMENT_ID")
Bun.env.PORT

const { DATABASE_URL, API_TOKEN: token } = process.env
```

Python:

```py
os.environ["DATABASE_URL"]
os.environ.get("API_TOKEN")
os.getenv("AWS_REGION")

from os import environ
environ["QUEUE_NAME"]
environ.get("OPTIONAL_FLAG")
```

Dynamic access such as `process.env[name]` cannot be resolved and is intentionally ignored.

## Configuration

Create `.envdript.json` in the project root:

```json
{
  "envFile": ".env.example",
  "ignore": ["NODE_ENV", "CI", "VERCEL_*"],
  "exclude": ["generated/", "examples/legacy/*"],
  "extensions": [".js", ".jsx", ".ts", ".tsx", ".py"],
  "failOn": ["missing", "duplicates"]
}
```

`failOn` controls the exit code, not what is displayed. The accepted values are `missing`, `unused`, and `duplicates`.

The scanner automatically skips common generated and dependency directories including `.git`, `node_modules`, `dist`, `build`, `coverage`, `.next`, and `.nuxt`.

## What envdript does not do

- It never reads `.env` secret values unless you explicitly select that file as the template.
- It does not execute source code.
- It does not modify configuration files unless you explicitly pass `--fix`.
- It does not try to infer dynamically constructed variable names.
- It does not synchronize secrets between machines or services.
- Its fix mode only appends empty placeholders; it never guesses values.

## Development

```sh
npm install
npm test
npm run envdript
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for the project workflow and current extension points.

## License

MIT
