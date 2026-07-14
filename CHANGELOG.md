# Changelog

This project follows [Semantic Versioning](https://semver.org/).

## 0.2.0 - Unreleased

### Added

- Static scanning for common Python `os.environ`, `os.getenv`, and imported `environ` access.
- SARIF 2.1.0 output for GitHub code scanning and other compatible consumers.
- Safe `--fix` mode that appends sorted, empty placeholders for missing variables.

### Changed

- Python files are included in the default source extensions.

## 0.1.0 - 2026-07-15

### Added

- Static scanning for Node.js, Vite, Deno, and Bun environment-variable access.
- Detection of variables missing from `.env.example`.
- Detection of unused and duplicated template entries.
- Text and JSON reports with CI-friendly exit codes.
- JSON configuration, wildcard ignores, and source exclusions.
