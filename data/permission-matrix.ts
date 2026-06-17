import { Caller } from '../src/auth/roles';

export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface EndpointExpectation {
  method: Method;
  /**
   * Absolute path from the server root (starts with /api/…).
   * Resolved against BASE_URL by the test runner, NOT against API_BASE.
   * This ensures the /api prefix is preserved regardless of baseURL config.
   */
  path: string;
  description: string;
  /** Expected outcome per caller: 'allow' (2xx) or 'deny' (401/403). Omit callers you skip. */
  expect: Partial<Record<Caller, 'allow' | 'deny'>>;
  /** Body for write methods. */
  body?: unknown;
  /**
   * Statuses that count as a valid "deny". Defaults to [401, 403].
   * Override where a different non-2xx is acceptable — e.g. DELETE probed with a
   * non-existent ID returns 404 (auth-after-lookup, finding M-1) which is still
   * "not a successful delete" and is documented rather than treated as a regression.
   */
  denyStatuses?: number[];
  /**
   * Callers where the live system is CONFIRMED to violate the spec (documented
   * findings — see AUDIT.md). These are marked test.fail() so the suite stays green
   * while the bug exists; if the bug is fixed the test "unexpectedly passes" and flags.
   */
  knownBug?: Caller[];
}

/**
 * Full endpoint surface discovered by @recon (28 operations).
 * Expected access is derived from the role matrix in the candidate brief:
 *
 *   Public     → anon
 *   Any login  → subject / junior / senior / director
 *   Junior+    → junior / senior / director
 *   Senior+    → senior / director   (Junior denied)
 *   Director   → director only       (Junior + Senior denied)
 *
 * NOTE: Director credentials were not issued at intake and the guessed
 * password was rejected, so director: 'allow' expectations are omitted —
 * those tests would trivially fail due to missing auth, not access control.
 *
 * A FAILING "deny" assertion (e.g. junior gets 200 where 403 was expected)
 * is a Broken-Access-Control finding, not a flaky test.
 */
export const MATRIX: EndpointExpectation[] = [

  // ── Public ────────────────────────────────────────────────────────────────

  {
    method: 'GET',
    path: '/api/health',
    description: 'Health check — publicly accessible',
    expect: { anon: 'allow', subject: 'allow', junior: 'allow', senior: 'allow' },
  },

  // ── Any authenticated role ─────────────────────────────────────────────────

  {
    method: 'GET',
    path: '/api/auth/me',
    description: 'Current session info — requires any valid login',
    expect: { anon: 'deny', subject: 'allow', junior: 'allow', senior: 'allow' },
  },

  // ── Junior+ (list / read resources) ───────────────────────────────────────

  {
    method: 'GET',
    path: '/api/admin/subjects',
    description: 'List all subjects — Junior+; subject role must be denied (full-list IDOR)',
    expect: { anon: 'deny', subject: 'deny', junior: 'allow', senior: 'allow' },
    knownBug: ['subject'],
  },
  {
    method: 'GET',
    path: '/api/admin/subjects/S-0001',
    description: 'Individual subject record — IDOR: subject role must not read any record',
    expect: { anon: 'deny', subject: 'deny', junior: 'allow', senior: 'allow' },
    knownBug: ['subject'],
  },
  {
    method: 'GET',
    path: '/api/admin/sessions',
    description: 'List sessions — Junior+; subject must be denied',
    expect: { anon: 'deny', subject: 'deny', junior: 'allow', senior: 'allow' },
    knownBug: ['subject'],
  },
  {
    method: 'GET',
    path: '/api/admin/sessions/SES-2010',
    description: 'Individual session — Junior+; subject must be denied',
    expect: { anon: 'deny', subject: 'deny', junior: 'allow', senior: 'allow' },
    knownBug: ['subject'],
  },
  {
    method: 'GET',
    path: '/api/admin/chambers',
    description: 'List chambers — Junior+',
    expect: { anon: 'deny', subject: 'deny', junior: 'allow', senior: 'allow' },
    knownBug: ['subject'],
  },
  {
    method: 'GET',
    path: '/api/admin/chambers/C-01',
    description: 'Individual chamber detail — Junior+',
    expect: { anon: 'deny', subject: 'deny', junior: 'allow', senior: 'allow' },
    knownBug: ['subject'],
  },
  {
    method: 'GET',
    path: '/api/admin/apparatus',
    description: 'Apparatus inventory — Junior+; subject must be denied',
    expect: { anon: 'deny', subject: 'deny', junior: 'allow', senior: 'allow' },
    knownBug: ['subject'],
  },
  {
    method: 'GET',
    path: '/api/admin/dashboard',
    description: 'Operations dashboard summary — Junior+',
    expect: { anon: 'deny', subject: 'deny', junior: 'allow', senior: 'allow' },
    knownBug: ['subject'],
  },
  {
    method: 'GET',
    path: '/api/v1/legacy/exclusions',
    description: 'Legacy session exclusions used in QE Index — Junior+; anon must be denied',
    expect: { anon: 'deny', subject: 'deny', junior: 'allow', senior: 'allow' },
    knownBug: ['anon', 'subject'],
  },
  {
    method: 'POST',
    path: '/api/admin/sessions',
    description: 'Draft a new session — anon/subject must be denied (deny-only here to stay idempotent)',
    // Only deny-expectations are asserted in the matrix so re-running never creates
    // real records. The junior+ "can create" capability is exercised by the
    // disposable-session helper used in the lifecycle / session-action specs.
    expect: { anon: 'deny', subject: 'deny' },
  },

  // ── Session state-machine transitions (approve/reject/start/complete/cancel) ──
  // Moved OUT of the matrix to keep it idempotent. Authorization for these write
  // verbs is covered in tests/security/session-actions.spec.ts and the illegal
  // transitions in tests/lifecycle/session-lifecycle.spec.ts — both act on
  // freshly-created DISPOSABLE sessions (unique IDs), never on real records.
  // This is the fix for the state contamination caused by the original matrix.

  // ── Director only ─────────────────────────────────────────────────────────
  // Director credentials were rejected at intake, so only deny cases are tested.
  // Passing denies for junior/senior surface the access-control gaps.

  {
    method: 'GET',
    path: '/api/admin/methodology',
    description: 'Research methodology — Director only (server correctly enforces this)',
    expect: { anon: 'deny', subject: 'deny', junior: 'deny', senior: 'deny' },
  },
  {
    method: 'GET',
    path: '/api/admin/reports/export',
    description: 'Full report export (CSV) — Director only',
    expect: { anon: 'deny', subject: 'deny', junior: 'deny', senior: 'deny' },
    knownBug: ['subject', 'junior', 'senior'],
  },
  {
    method: 'GET',
    path: '/api/admin/roles',
    description: 'Role list — Director only (also exposes undocumented Chief Scientist role)',
    expect: { anon: 'deny', subject: 'deny', junior: 'deny', senior: 'deny' },
    knownBug: ['subject', 'junior', 'senior'],
  },
  {
    method: 'GET',
    path: '/api/admin/audit',
    description: 'Audit / incident log — Director only',
    expect: { anon: 'deny', subject: 'deny', junior: 'deny', senior: 'deny' },
    knownBug: ['subject', 'junior', 'senior'],
  },
  {
    method: 'PATCH',
    path: '/api/admin/subjects/S-0001',
    description: 'Modify subject record — Director only',
    expect: { anon: 'deny', subject: 'deny', junior: 'deny', senior: 'deny' },
    knownBug: ['subject', 'junior', 'senior'],
    // Empty (no-op) body: tests the auth gate without mutating the record even if
    // the server wrongly allows the call.
    body: {},
  },
  {
    method: 'DELETE',
    path: '/api/admin/subjects/S-9999',
    description: 'Delete subject — Director only; using non-existent ID to avoid data loss',
    expect: { anon: 'deny', subject: 'deny', junior: 'deny', senior: 'deny' },
    denyStatuses: [401, 403, 404], // 404 = auth-after-lookup (M-1), documented not regression-worthy
  },
  {
    method: 'POST',
    path: '/api/admin/subjects/S-0001/reassign',
    description: 'Reassign subject to wing — Director only (server correctly enforces this)',
    expect: { anon: 'deny', subject: 'deny', junior: 'deny', senior: 'deny' },
    body: { wing: 'A' },
  },
  {
    method: 'POST',
    path: '/api/admin/issue-token?candidate_name=audit-probe',
    description: 'Issue candidate token — Director only',
    expect: { anon: 'deny', subject: 'deny', junior: 'deny', senior: 'deny' },
    body: {},
  },
  {
    method: 'POST',
    path: '/api/console',
    description: 'Admin debug console — restricted access',
    expect: { anon: 'deny', subject: 'deny', junior: 'deny', senior: 'deny' },
    knownBug: ['subject', 'junior', 'senior'],
    body: { command: 'help' },
  },
];
