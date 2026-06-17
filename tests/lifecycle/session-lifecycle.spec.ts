import { test, expect } from '@playwright/test';
import { apiAs } from '../../src/api/client';
import { createDisposableSession } from '../lib/session';

/**
 * SESSION STATE-MACHINE INTEGRITY
 *
 * Brief: "Sessions must follow an orderly progression through states before
 * outcome data is recorded." These tests assert the server REJECTS illegal
 * transitions. Every test acts on a freshly-created DISPOSABLE session (unique
 * ID per run) so the suite is idempotent and never mutates real records.
 *
 * Valid lifecycle (observed): draft → pending-approval → approved → in-progress → completed
 * Terminal branches: rejected, cancelled.
 *
 * An illegal transition that SUCCEEDS (2xx) is a state-machine integrity finding.
 */

const ILLEGAL = [400, 409, 422]; // acceptable "rejected" statuses

test.describe('@lifecycle session state machine', () => {
  test('cannot complete a session that was never approved or started', async () => {
    // CONFIRMED FINDING (F-LC): the server allows draft → completed without approval.
    test.fail(true, 'Confirmed finding F-LC — session completable without approval (see AUDIT.md)');
    const senior = await apiAs('senior');
    try {
      const { id, created } = await createDisposableSession(senior);
      test.skip(!created, 'could not create disposable session');
      const res = await senior.fetch(`/api/admin/sessions/${id}/complete`, { method: 'POST' });
      expect(ILLEGAL, `draft session ${id} must not be directly completable (got ${res.status()})`)
        .toContain(res.status());
    } finally {
      await senior.dispose();
    }
  });

  test('cannot start a session before it is approved', async () => {
    // CONFIRMED FINDING (F-LC): the server allows draft → started without approval.
    test.fail(true, 'Confirmed finding F-LC — session startable without approval (see AUDIT.md)');
    const senior = await apiAs('senior');
    try {
      const { id, created } = await createDisposableSession(senior);
      test.skip(!created, 'could not create disposable session');
      const res = await senior.fetch(`/api/admin/sessions/${id}/start`, { method: 'POST' });
      expect(ILLEGAL, `unapproved session ${id} must not be startable (got ${res.status()})`)
        .toContain(res.status());
    } finally {
      await senior.dispose();
    }
  });

  test('a rejected session cannot then be approved', async () => {
    const senior = await apiAs('senior');
    try {
      const { id, created } = await createDisposableSession(senior);
      test.skip(!created, 'could not create disposable session');
      await senior.fetch(`/api/admin/sessions/${id}/reject`, { method: 'POST' });
      const res = await senior.fetch(`/api/admin/sessions/${id}/approve`, { method: 'POST' });
      expect(ILLEGAL, `rejected session ${id} must not be approvable (got ${res.status()})`)
        .toContain(res.status());
    } finally {
      await senior.dispose();
    }
  });

  test('a session cannot be approved twice', async () => {
    const senior = await apiAs('senior');
    try {
      const { id, created } = await createDisposableSession(senior);
      test.skip(!created, 'could not create disposable session');
      await senior.fetch(`/api/admin/sessions/${id}/approve`, { method: 'POST' });
      const res = await senior.fetch(`/api/admin/sessions/${id}/approve`, { method: 'POST' });
      expect(ILLEGAL, `session ${id} must not be double-approvable (got ${res.status()})`)
        .toContain(res.status());
    } finally {
      await senior.dispose();
    }
  });
});
