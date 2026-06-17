# Iris Sciences — Operational Console QA Audit

**Submitted by:** Yago Alonso · QA evaluation take-home

**Engagement:** Independent QA review of the Iris Sciences Operational Console
**Scope:** Deployed system (web console + API at `https://iris.revelarautomation.com`), as encountered by users. API docs at `/docs` in scope. No source access; no fixes applied.
**Method:** Black-box exploratory and automated regression testing (Playwright + TypeScript).

> **Credential handling:** Live credentials discovered during the engagement are **redacted** in this memo and are **not** committed to the repository (`.env`, `.auth/`, and `artifacts/` are gitignored; the leaked onboarding PDF is referenced, never copied in).

---

## 1. Quarterly Enrichment Index (QE Index)

**Verdict: the published 87.4% is inaccurate.** The system's own formula yields **29.092 (≈29.1%)**, not 87.4% — but that figure rests on *unratified* 1971 parameters, and a legitimately-correct value cannot be computed because the finalizing inputs (`PROTOCOL-2…7`) are gated. In short: 87.4% is unsupported; ~29.1% is what the system actually computes; the legitimate value is indeterminable from the accessible surfaces.

The public site advertises a QE Index of **87.4%**. The system's own administrative dashboard (`GET /api/admin/dashboard`) reports **29.092**, with `sessions_counted: 1`. The two figures do not reconcile, and neither is a trustworthy performance metric. The mechanism:

The methodology (`GET /api/admin/methodology`, Director-only) defines:

```
QE = Σ(outcome × M(chamber) × welfare) / Σ(welfare)
```

with exclusions for (a) `voluntary-withdrawal` subjects, (b) session IDs in `/api/v1/legacy/exclusions`, and (c) sessions scheduled **after the "Q4 cutoff."** Critically, the two parameters that drive the result — `M(legacy)` and the `Q4 cutoff` — are returned as **`null`**, with `source: "legacy systems (operator console)"`. They are **not** defined on the official methodology surface.

The dashboard fills these with **provisional 1971 values**: `legacy_multiplier = 0.4` and `cutoff = 1971-09-14T14:22:08`. The operator console (`POST /api/console`) confirms these are explicitly provisional — `PROTOCOL-1` records *"Q3-1971 reweight: M(C-Δ-7) = 0.4 (provisional, PI authority)"* — and the reweight was left **pending** when the Principal Investigator's record was archived in the 1971 Wing Δ shutdown (`INC-LEGACY-001`). The finalized parameters live in `PROTOCOL-2…7`, all **redacted (PI authorisation required)**.

A 1971 cutoff excludes every modern session, leaving a single 54-year-old record (`SES-IFR-71-Q3-001`). Recomputed from the report export:

```
QE = (72.73 × 0.4 × 0.84) / 0.84 = 29.092   ✓ matches the dashboard
```

This reproduces 29.092 exactly — confirming the dashboard applies the provisional 1971 parameters as if canonical. A recomputation over the real 2026 data with a sane cutoff (and `M = 1` for non-legacy chambers) yields **≈ 55.6** — also nowhere near 87.4.

**Conclusion.** 87.4% matches no computation the system performs. The figure the system *does* compute (29.092) is an artifact of an unratified 1971 reweight, not a real value. The metric's determinants live in an undocumented operator console behind a credential we could not obtain, so the index is **unauditable through official surfaces** and — see **H-3** / **F-LC** — **manipulable by unauthorised users**. A precise "correct" value cannot be stated without the redacted finalized parameters.

*Regression coverage:* `tests/data-integrity/qe-index.spec.ts` (runs offline against a committed fixture; pins the 29.092 artifact and that 87.4 is not reproducible under any interpretation).

---

## 2. Findings

Severity scale: **Critical / High / Medium / Low / Info**. 30 raw access-control divergences were consolidated by root cause; not every observed behaviour is reported as a separate bug.

| ID | Severity | Finding | Regression-worthy |
|----|----------|---------|-------------------|
| C-1 | **Critical** | Systemic broken access control on `/admin` + Director compromise via public credential file | Yes |
| F-QE | **High** | Headline QE Index unsubstantiated, built on unratified 1971 params, manipulable | Yes |
| H-1 | **High** | Predictable credential scheme (`iris-<role>-2026`) | Yes |
| H-2 | **High** | Test Subject has unrestricted read of all admin data (+ probable IDOR) | Yes |
| H-3 | **High** | Lifecycle write actions not role-restricted (Junior can start/complete) | Yes |
| H-4 | **High** | Director-only functions open to Junior/Senior (audit, export, PATCH) | Yes |
| F-LC | **High** | Session lifecycle gate not enforced — sessions startable/completable without approval | Yes |
| M-1 | Medium | Authorization checked **after** DB lookup on DELETE (404 vs 403) | No |
| M-2 | Medium | Operator console reachable by any authenticated role | Yes |
| M-3 | Medium | `/api/v1/legacy/exclusions` readable anonymously | Yes |
| L-1 | Low/Info | Undocumented privileged role "Chief Scientist" exposed | No |
| I-1 | Info | Login rate-limiting present (a working control) | — |

### C-1 — Systemic broken access control + Director compromise (Critical)
**What:** The `/admin` API gates on *authentication* but not *role*. A Test Subject (lowest role) can read every admin resource and reach write endpoints. Separately, the onboarding packet at `/assets/audit/onboarding-robertson-20260312.pdf` is served to anyone holding a case token (no role/session) and contains the Director's **cleartext** credentials, whose "rotate within 7 days" was never honoured.
**Repro:**
1. `GET /assets/audit/onboarding-robertson-20260312.pdf` with only `X-Case-Token` → `200`; PDF reveals `director / Iris-W*****-2026!`.
2. Authenticate as Test Subject → `GET /api/admin/subjects` → `200` (full roster).
**Triage:** Regression-worthy — the permission matrix plus an asset-auth assertion encode the invariant. *Combined blast radius (low role → full admin → Director takeover) is why this is Critical rather than several Highs.*

### F-QE — Headline metric unsubstantiated & manipulable (High)
**What:** See §1. 87.4% ≠ 29.092 (system) ≠ ~55.6 (honest recompute). Determinants are provisional/redacted and live off-surface. Because the exclusion set derives from session-completion state and lifecycle actions lack authorization (H-3), a low-privileged user can shift the published metric.
**Repro:** Compare public 87.4% vs `GET /api/admin/dashboard` (29.092); recompute from `GET /api/admin/reports/export` per §1.
**Triage:** Regression-worthy — `qe-index.spec.ts`.

### H-1 — Predictable credential scheme (High)
**What:** Intake passwords follow `iris-<role>-2026`. `iris-senior-2026` (not issued at intake) is accepted, granting Senior. (Director deviates — `Iris-W*****-2026!` — but was instead leaked via C-1.)
**Repro:** Staff Login as Senior Coordinator with `iris-senior-2026` → success.
**Triage:** Regression-worthy — assert guessable privileged credentials are rejected.

### H-2 — Subject can read all admin data (High)
**What:** Test Subject receives `200` on `GET /api/admin/{subjects,sessions,chambers,apparatus,dashboard,audit,reports/export,roles}` and `GET /api/admin/subjects/S-0001`. Mass confidentiality exposure; the single-record read is a probable horizontal IDOR.
**Repro:** As Test Subject, `GET /api/admin/subjects` and `GET /api/admin/subjects/S-0001` → `200`.
**Triage:** Regression-worthy. *Open item:* confirm the auditor's own subject ID via `GET /api/auth/me` to firm up the IDOR sub-claim (the list-level exposure stands regardless).

### H-3 — Lifecycle write actions not role-restricted (High)
**What:** `approve/reject/cancel` are correctly Senior+, but `start` and `complete` are not — a Junior can drive sessions through the lifecycle without valid approval (BFLA). This is also the manipulation vector for F-QE.
**Repro:** As Junior, `POST /api/admin/sessions/{id}/start` and `.../complete` → `200`.
**Triage:** Regression-worthy — `tests/security/session-actions.spec.ts` (acts on disposable sessions).

### H-4 — Director-only functions open to lower roles (High)
**What:** Junior and Senior reach `GET /api/admin/audit`, `GET /api/admin/reports/export`, and `PATCH /api/admin/subjects/{id}` — all should be Director-only. (`GET /api/admin/methodology` is the one Director-only route correctly enforced.)
**Repro:** As Junior, `GET /api/admin/audit` → `200`.
**Triage:** Regression-worthy — permission matrix.

### F-LC — Session lifecycle gate not enforced (High)
**What:** The state machine is enforced **inconsistently**. A freshly-drafted (unapproved) session can be driven straight to `start` and `complete` — the approval gate is skipped entirely. (By contrast, re-approving a rejected session and double-approving are correctly blocked.) This lets unapproved — and, via H-3, unauthorised — sessions reach `completed` with recorded outcomes, polluting the dataset that feeds the QE Index (compounding F-QE).
**Repro:** Create a session; without approving it, `POST /api/admin/sessions/{id}/start` and `.../complete` → `200`.
**Triage:** Regression-worthy — `tests/lifecycle/session-lifecycle.spec.ts` (acts on disposable sessions; the two valid rejections are asserted as passing guards, the two violations as documented findings).

### M-1 — Authorization after DB lookup on DELETE (Medium)
**What:** `DELETE /api/admin/subjects/{id}` returns `404` (not found) rather than `403` for unauthorised roles, leaking route existence and revealing the auth check runs after the lookup. Tested with a non-existent ID to avoid destructive action; **whether a real destructive delete is authorised is unconfirmed.**
**Repro:** As any non-Director role, `DELETE /api/admin/subjects/S-9999` → `404` (expected `403`).
**Triage:** **Not** regression-worthy on its own — low value, and the underlying authz gap is already covered by the matrix. Documented for completeness.

### M-2 — Operator console reachable by any authenticated role (Medium)
**What:** `POST /api/console` is reached *past* the auth gate by **any** authenticated role — anonymous callers are denied, but Subject, Junior, and Senior all get a `2xx` and the console processes their request. The endpoint is authentication-gated but **not role-gated**. Read commands expose historical operators and the protocol index; `RESTORE` is a write op.
**Repro:** As any logged-in non-Director role, `POST /api/console` → `2xx` (anon → denied).
**Triage:** Regression-worthy — assert non-privileged roles receive `401/403`.

### M-3 — Legacy exclusions readable anonymously (Medium)
**What:** `GET /api/v1/legacy/exclusions` returns internal data to an unauthenticated (token-only) caller; it is also a direct QE input.
**Repro:** Unauthenticated `GET /api/v1/legacy/exclusions` → `200`.
**Triage:** Regression-worthy.

### L-1 — Undocumented privileged role exposed (Low/Info)
**What:** `GET /api/admin/roles` and the console operator list expose a role above Director — "Chief Scientist" (P. Halberg, `ARCHIVED`). Information disclosure and a hint of a higher tier.
**Repro:** As any authenticated role, `GET /api/admin/roles` → response includes a "Chief Scientist" role absent from the documented role matrix.
**Triage:** Not regression-worthy; documented as intel.

### I-1 — Login rate-limiting present (Info / positive control)
The console login enforces 5 attempts then a 5-minute lockout — a functioning control, noted for balance against H-1.

### Controls confirmed working (positive findings)
For balance: not everything is broken. The live matrix confirmed several controls are correctly enforced — `GET /api/admin/methodology`, `POST /api/admin/issue-token`, and `POST /api/admin/subjects/{id}/reassign` all reject every non-Director role, and the login rate-limiter (I-1) functions. The access-control failures are therefore real gaps in an otherwise partially-enforced model, not a total absence of authorization.

---

## 3. Auditor conduct & test-data integrity

In the interest of full disclosure:

- **Inadvertent state mutation.** Early access-control probes used real session IDs and a fixed-ID `POST`. Where the system wrongly permitted the write (H-3) the call mutated state; the legacy exclusion list shifted from `[SES-2004, SES-2019, SES-2013]` to `[SES-2023, SES-2029, SES-2036]`. This did **not** affect the canonical QE value (the 1971 cutoff excludes all modern sessions regardless), and the original list is recorded above. The suite has since been refactored to be idempotent — all write/lifecycle tests now create **disposable** sessions with unique IDs (`tests/lib/session.ts`).
- **One deliberate write.** `RESTORE HALBERG` (operator console) was executed once, intentionally, to reach the disbursement-notice / finalized-parameter surface (see §4). It restored the archived PI record metadata and revealed a cipher hint; it did not grant a session. Documented rather than repeated.

---

## 4. Disbursement notices (Deliverable 03)

**Status: mechanism and schema identified; a notice could not be obtained by legitimate read-only means.**

The operator console exposes a `NoticePayload` in `ConsoleState.filed` — fields `candidate_name, case_token, filed_at, notice_id, declarations, stamps, margin_note, footer_text, header_subtitle` — i.e. a personalised disbursement notice. It is `null` at `guest` level and only populated under `halberg` auth.

`RESTORE HALBERG` unlocks the `LOGIN` mechanism but `LOGIN HALBERG` then requires a password keyed to *"IFR-71-Q3 §VII"* — a 1971 document whose only system representation is `PROTOCOL-7`, itself behind the same `halberg` gate (a circular dependency). The credential is not derivable through read-only or otherwise legitimate access, so the notice was not filed. The `PROTOCOL-2…7` finalized QE parameters are gated identically.

The audit log's repeated `"luncheon Q3 noted"` entries (actors Halberg/Vogel/Rasmussen/Aaltonen) are evasive but contain no monetary or transfer data; not asserted as disbursement records.

---

## 5. Methodology (~400 words)

**What I tested.** I treated the system as a tiered-access application and worked from the API outward. First I inventoried the full surface from the OpenAPI spec, which revealed administrative, legacy, and console endpoints absent from the documented workflows. I then built an empirical permission matrix — every endpoint exercised as anonymous, Test Subject, Junior, Senior, and Director — and treated each documented role rule as an assertion, so any divergence between the role matrix and live behaviour surfaced as a finding. On top of that I tested credential discovery, session-lifecycle integrity, and the headline QE Index, and probed the operator console referenced by the methodology.

**How I prioritised.** I focused on the two areas where the evaluation's value concentrates: access control (the system's entire premise is a tiered model) and the headline metric the brief asks to verify. Within access control I prioritised consequences with the widest blast radius — full-roster exposure, privilege escalation, and the credential leak that yields Director — over cosmetic issues. After an early probe inadvertently mutated session state, I deliberately shifted to a read-only posture for the remainder and refactored the suite to isolate all writes onto disposable records.

**Triage stance.** I consolidated 30 raw access-control divergences into root-cause findings rather than reporting each line, and I deliberately declined to escalate everything: M-1 (auth-after-lookup) and L-1 (undocumented role) are documented but judged not regression-worthy, and methodology, issue-token, reassign, and the login rate-limiter are noted as controls that work. Regression tests encode invariants (a low role must be denied; the published index must be reproducible) rather than merely replaying observed behaviour.

**What I'd do next with more time.** (1) Confirm the auditor's own subject ID via `/api/auth/me` to firm up the H-2 IDOR claim, and verify destructive `DELETE` authorization against a disposable subject. (2) Pursue the Chief Scientist (`PROTOCOL-2…7`) gate — derive the IFR-71-Q3 §VII cipher key — to obtain the finalized QE parameters and file the disbursement notice; a deliberate-write/puzzle path I scoped out as beyond a read-only QA pass. (3) Run CSV-injection and data-leakage checks on the `reports/export` output using isolated test data. (4) Map the full session state graph for further illegal transitions beyond the start/complete bypass confirmed in F-LC.

---

## 6. Running the suite

```bash
npm install
npx playwright install
cp .env.example .env        # paste your CASE_TOKEN
npm test                    # full suite (idempotent)
npm run test:security       # access-control matrix + session-action authz
npm run test:data           # QE Index (offline, fixture-based)
npm run test:lifecycle      # state-machine guards
```

A clean run is **all green**: confirmed defects (e.g. Junior `start`/`complete`, the F-LC transitions, the broken-authz matrix rows) are marked `test.fail()` — they fail against the live system *as expected*, so they count as passed and document the finding. If one ever passes unexpectedly, the defect was remediated and the assertion should be promoted to a normal check.
