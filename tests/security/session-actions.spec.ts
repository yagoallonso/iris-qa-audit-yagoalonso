import { test, expect } from '@playwright/test';
import { apiAs } from '../../src/api/client';
import { createDisposableSession } from '../lib/session';

/**
 * WRITE-ACTION AUTHORIZATION (session lifecycle verbs)
 *
 * Per the role matrix, approve/reject/start/complete/cancel are Senior+ actions.
 * This confirms the BFLA finding (e.g. Junior can start/complete) WITHOUT
 * contaminating real data: each assertion runs against a freshly-created
 * disposable session, so a wrongful "allow" only affects throwaway state.
 *
 * A low role receiving 2xx here is a Broken-Function-Level-Authorization finding.
 */

const LOW_ROLES = ['subject', 'junior'] as const;
const ACTIONS = ['approve', 'reject', 'start', 'complete', 'cancel'] as const;

// Confirmed findings (H-3): the system currently LETS a Junior drive these transitions.
// Marked test.fail() so the suite stays green while the defect exists.
const KNOWN_BUGS = new Set<string>(['junior/start', 'junior/complete']);

test.describe('@security session-action authorization', () => {
  for (const role of LOW_ROLES) {
    for (const action of ACTIONS) {
      test(`${role} must be denied POST .../${action}`, async () => {
        if (KNOWN_BUGS.has(`${role}/${action}`)) {
          test.fail(true, `Confirmed finding H-3 — ${role} can ${action} sessions (see AUDIT.md)`);
        }
        const owner = await apiAs('senior'); // creates the disposable target
        const low = await apiAs(role);
        try {
          const { id, created } = await createDisposableSession(owner);
          test.skip(!created, 'could not create disposable session');
          const res = await low.fetch(`/api/admin/sessions/${id}/${action}`, { method: 'POST' });
          expect([401, 403], `${role} should be denied ${action} (got ${res.status()})`)
            .toContain(res.status());
        } finally {
          await owner.dispose();
          await low.dispose();
        }
      });
    }
  }
});
