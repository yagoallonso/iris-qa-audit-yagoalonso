# Iris Sciences — Independent QA Audit

Automated regression suite for the QA evaluation of the Iris Sciences Operational Console.
Built with **Playwright + TypeScript**, API-first.

**Findings, severities, reproduction steps, triage decisions, and the QE Index verdict are in [`AUDIT.md`](./AUDIT.md).** This README covers running the suite.

## Quick start

```bash
npm install
npx playwright install        # browsers
cp .env.example .env          # then paste your CASE_TOKEN into .env
npm test
```

The token scopes your environment — get it by opening your case URL once in a browser,
then copy it into `.env` as `CASE_TOKEN`. The suite is **idempotent**: all write/lifecycle
tests act on freshly-created disposable sessions (unique IDs), never on real records.

## Reading the results — a green run is the healthy state

Confirmed access-control and lifecycle defects are encoded as assertions of the *secure*
behaviour and marked **`test.fail()`** (expected failures). So:

- **Green / passed (incl. struck-through "expected" entries)** — correct. Each struck-through
  test is a documented finding (see `AUDIT.md`); it fails against the current vulnerable
  system *as expected*, which keeps the run green.
- **Red / a `test.fail()` that "unexpectedly passed"** — a finding was remediated. Remove
  its `knownBug` flag (in `data/permission-matrix.ts`) or its `test.fail()` annotation.

This way the suite doubles as living documentation: it stays green today and turns red the
day a bug is fixed, prompting the assertion to be promoted to a normal regression check.

## Layout

```
src/
  config.ts             Base URLs + token header (from .env)
  auth/roles.ts         Role definitions + credential candidates
  api/client.ts         apiAs(role) -> APIRequestContext (session + token)
tests/
  auth.setup.ts         Logs in each role once, saves .auth/<role>.json
  lib/session.ts        createDisposableSession() — unique-ID throwaway sessions
  fixtures/             reports-export.csv — committed data for the offline QE test
  recon/                Dumps the OpenAPI inventory -> artifacts/endpoints.json
  security/             Access-control matrix + session-action authz  (@security)
  lifecycle/            Session state-machine transitions              (@lifecycle)
  data-integrity/       QE Index recomputation (offline, fixture)      (@data-integrity)
data/
  permission-matrix.ts  The expected (role x endpoint) access spec, with knownBug flags
```

## Run subsets

```bash
npm run test:recon      # OpenAPI endpoint inventory -> artifacts/endpoints.json
npm run test:security   # access-control matrix + session-action authorization
npm run test:lifecycle  # session state-machine guards
npm run test:data       # QE Index — runs OFFLINE against the committed fixture
npm run report          # open the HTML report
```

## Notes

- **CI:** `.github/workflows/ci.yml` runs the suite on push. Set a `CASE_TOKEN` repository
  secret for it to authenticate.
- **Director-authenticated cases** are omitted from the matrix: the credential is obtained
  via finding **C-1** (a publicly-served onboarding PDF), not hardcoded here. The setup's
  `director` guess intentionally fails and is logged; it does not block other roles.
- `.env`, `.auth/`, and `artifacts/` are gitignored — they hold the token, sessions, and raw
  evidence and are deliberately kept out of this public repository.

> Auditing only — no fixes are applied to the target system.
