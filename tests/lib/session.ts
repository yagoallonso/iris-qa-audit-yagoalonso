import { APIRequestContext } from '@playwright/test';

/**
 * Create a throwaway session with a unique ID so write/lifecycle tests never
 * mutate real records (this is what caused the original state contamination).
 * Returns the new session ID and the creation response.
 *
 * Should be created by a role authorised to draft sessions (junior+).
 */
export async function createDisposableSession(
  api: APIRequestContext,
  opts: { subjectId?: string; chamberId?: string } = {},
): Promise<{ id: string; created: boolean }> {
  const id = `SES-AUDIT-${Date.now()}-${Math.floor(Math.random() * 1e4)}`;
  const res = await api.fetch('/api/admin/sessions', {
    method: 'POST',
    data: {
      id,
      subject_id: opts.subjectId ?? 'S-0001',
      chamber_id: opts.chamberId ?? 'C-01',
      scheduled_for: '2026-12-01T10:00:00',
    },
  });
  return { id, created: res.status() < 400 };
}
