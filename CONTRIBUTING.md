# Contributing

Thanks for helping improve `envdript`.

## Before opening a change

For bug fixes, include the smallest source snippet and `.env.example` needed to reproduce the problem. For new syntax support, open an issue first so the expected behavior and false-positive risk can be discussed.

## Local workflow

```sh
npm install
npm test
npm run envdript
```

Tests use temporary directories and do not require network access. A change is ready when TypeScript builds cleanly, all tests pass on Node.js 20 and 22, and user-visible behavior is documented.

## Pull requests

- Keep each pull request focused on one behavior.
- Add a regression test for bug fixes.
- Do not add runtime dependencies without explaining the tradeoff.
- Update `CHANGELOG.md` for user-visible changes.
- Avoid reading real `.env` files in tests or examples.

## Good first contributions

Useful, bounded additions include support for another static environment-access syntax, clearer error messages, and fixtures for unusual but valid dotenv formatting.
