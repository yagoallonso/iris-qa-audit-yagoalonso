import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { apiAs } from '../../src/api/client';

/**
 * Pulls the OpenAPI spec and writes a sorted operation inventory to
 * artifacts/endpoints.json. This is your map of the FULL surface — including
 * operations not mentioned in the documented workflows. Use it to expand
 * data/permission-matrix.ts.
 */
test('@recon dump OpenAPI endpoint inventory', async () => {
  const api = await apiAs('anon');

  // The spec is usually at /openapi.json; FastAPI sometimes nests it. Try a couple.
  let res = await api.fetch('/openapi.json').catch(() => null);
  if (!res || !res.ok()) res = await api.fetch('/../openapi.json').catch(() => null);

  test.skip(!res || !res.ok(), 'openapi.json not reachable — confirm the path against /docs');

  const spec = await res!.json();
  const paths: Record<string, Record<string, unknown>> = spec.paths ?? {};
  const inventory: string[] = [];
  for (const [p, methods] of Object.entries(paths)) {
    for (const m of Object.keys(methods)) inventory.push(`${m.toUpperCase()} ${p}`);
  }
  inventory.sort();

  fs.mkdirSync('artifacts', { recursive: true });
  fs.writeFileSync('artifacts/endpoints.json', JSON.stringify(inventory, null, 2));
  console.log(`Discovered ${inventory.length} operations:\n${inventory.join('\n')}`);

  expect(inventory.length).toBeGreaterThan(0);
  await api.dispose();
});
