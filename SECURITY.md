# Security policy

## Supported versions

Until the first stable release, only the newest published version receives security fixes.

## Reporting a vulnerability

Please do not open a public issue for a suspected vulnerability. Use [GitHub's private vulnerability reporting form](https://github.com/robyroro/envdript/security/advisories/new).

`envdript` is designed to scan source text and environment-variable names. Reports and reproductions must not include real secret values or private `.env` files.

## Automated protection

The repository uses GitHub secret scanning with push protection, CodeQL analysis for JavaScript/TypeScript and GitHub Actions, Dependabot vulnerability alerts and security updates, and weekly dependency-update checks. Changes to `main` must pass the required CI and security checks through a pull request.
