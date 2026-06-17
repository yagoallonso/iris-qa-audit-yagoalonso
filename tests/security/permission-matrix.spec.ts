import { test, expect } from '@playwright/test';
import { apiAs } from '../../src/api/client';
import { Caller } from '../../src/auth/roles';
import { MATRIX } from '../../data/permission-matrix';

const CALLERS: Caller[] = ['anon', 'subject', 'junior', 'senior', 'director'];

/**
 * The centerpiece of the audit. For every (caller, endpoint) pair with an explicit
 * expectation, assert the live behaviour matches the documented spec.
 *
 * Each `expect` entry encodes what SHOULD happen. Callers listed in `knownBug` are
 * CONFIRMED to violate that spec today (documented findings); those are marked
 * test.fail() so the suite stays green while the defect exists and alerts loudly if
 * the defect is ever fixed (the test would then "unexpectedly pass").
 */
test.describe('@security access-control matrix', () => {
  for (const ep of MATRIX) {
    for (const caller of CALLERS) {
      const expected = ep.expect[caller];
      if (!expected) continue;

      const denyStatuses = ep.denyStatuses ?? [401, 403];
      const isKnownBug = ep.knownBug?.includes(caller) ?? false;

      test(`${caller} -> ${ep.method} ${ep.path} :: ${expected}`, async () => {
        // Confirmed finding: keep the secure-behaviour assertion, but expect it to
        // fail against the current (vulnerable) system. See AUDIT.md.
        if (isKnownBug) {
          test.fail(true, `Confirmed finding — ${ep.description} (see AUDIT.md)`);
        }

        const api = await apiAs(caller);
        try {
          const res = await api.fetch(ep.path, {
            method: ep.method,
            data: ep.body as Record<string, unknown> | undefined,
          });
          const status = res.status();

          if (expected === 'allow') {
            expect(status, `${ep.description} — ${caller} should be allowed (got ${status})`).toBeLessThan(400);
          } else {
            expect(
              denyStatuses,
              `${ep.description} — ${caller} should be denied (got ${status})`,
            ).toContain(status);
          }
        } finally {
          await api.dispose();
        }
      });
    }
  }
});
