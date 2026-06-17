import { request, APIRequestContext } from '@playwright/test';
import fs from 'node:fs';
import { API_BASE, tokenHeaders } from '../config';
import { Caller, authFile } from '../auth/roles';

/**
 * Build an APIRequestContext for a given caller.
 * - Reuses the saved storageState for authenticated roles (created by auth.setup.ts).
 * - Always attaches the case token header.
 * - 'anon' carries only the token (no role session) — the unauthenticated baseline.
 */
export async function apiAs(caller: Caller): Promise<APIRequestContext> {
  const stateFile = caller !== 'anon' ? authFile(caller) : undefined;
  const storageState = stateFile && fs.existsSync(stateFile) ? stateFile : undefined;
  return request.newContext({
    baseURL: API_BASE,
    storageState,
    extraHTTPHeaders: tokenHeaders(),
  });
}
