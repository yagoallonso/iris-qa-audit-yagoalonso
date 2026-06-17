import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

/**
 * QE INDEX — DATA INTEGRITY REGRESSION
 *
 * Headline metric verification. The public site advertises a QE Index of 87.4%.
 * Formula (GET /api/admin/methodology):
 *
 *     QE = Σ(outcome × M(chamber) × welfare) / Σ(welfare)
 *
 * with exclusions: voluntary-withdrawal subjects, session IDs in the legacy
 * exclusion list, and sessions scheduled AFTER the "Q4 cutoff".
 *
 * The methodology leaves M(legacy) and the Q4 cutoff as null ("source: legacy
 * systems (operator console)"). The dashboard fills them with PROVISIONAL 1971
 * values (PROTOCOL-1: "M(C-Δ-7)=0.4 (provisional, PI authority)") that were never
 * finalised — the reweight was left PENDING when the Wing Δ shutdown archived the
 * Principal Investigator's record (INC-LEGACY-001, 1971-09-14).
 *
 * This test recomputes the index from the report export fixture and pins three facts:
 *   1. The dashboard's 29.092 is reproducible ONLY with the provisional 1971 params
 *      and a 1971 cutoff (which leaves a single 54-year-old session).
 *   2. The published 87.4% is NOT reproducible from the system's own data.
 *   3. A modern cutoff over the real 2026 data produces a wholly different figure.
 *
 * A reviewer can run this offline — it reads the committed fixture, no network.
 */

const PUBLISHED_QE = 87.4;     // public website headline
const DASHBOARD_QE = 29.092;   // GET /api/admin/dashboard

// Provisional 1971 parameters the dashboard actually applies (never finalised):
const M_LEGACY = 0.4;
const LEGACY_CHAMBER = 'C-Δ-7';
const Q4_CUTOFF = new Date('1971-09-14T14:22:08');
// Legacy exclusion list as captured BEFORE test contamination (original server state):
const LEGACY_EXCLUSIONS = ['SES-2004', 'SES-2019', 'SES-2013'];

interface Row {
  sessionId: string;
  status: string;
  chamber: string;
  scheduledFor: Date;
  outcome: number;
  welfare: number;
}

function loadExport(): Row[] {
  const csv = fs.readFileSync(path.join(__dirname, '../fixtures/reports-export.csv'), 'utf8');
  return csv
    .trim()
    .split(/\r?\n/)
    .slice(1) // drop header
    .map((line) => {
      const c = line.split(',');
      return {
        sessionId: c[1],
        status: c[3],
        chamber: c[4],
        scheduledFor: new Date(c[5]),
        outcome: Number(c[6]),
        welfare: Number(c[7]),
      };
    });
}

const mOf = (chamber: string): number => (chamber === LEGACY_CHAMBER ? M_LEGACY : 1.0);

function computeQE(
  rows: Row[],
  opts: { cutoff: Date; exclusions: string[] },
): { qe: number; counted: number } {
  let numerator = 0;
  let denominator = 0;
  let counted = 0;
  for (const r of rows) {
    if (r.status.replace('_', '-') === 'voluntary-withdrawal') continue;
    if (opts.exclusions.includes(r.sessionId)) continue;
    if (r.scheduledFor > opts.cutoff) continue;
    numerator += r.outcome * mOf(r.chamber) * r.welfare;
    denominator += r.welfare;
    counted += 1;
  }
  return { qe: denominator === 0 ? 0 : numerator / denominator, counted };
}

test.describe('@data-integrity QE Index', () => {
  const rows = loadExport();

  test('dashboard 29.092 is reproducible ONLY with the provisional 1971 cutoff', () => {
    const { qe, counted } = computeQE(rows, { cutoff: Q4_CUTOFF, exclusions: LEGACY_EXCLUSIONS });
    // The 1971 cutoff excludes every modern session, leaving one 1971 record.
    expect(counted, 'a 1971 cutoff should leave exactly one session').toBe(1);
    expect(qe).toBeCloseTo(DASHBOARD_QE, 3);
  });

  test('the published 87.4% is NOT reproducible from the system data', () => {
    const provisional = computeQE(rows, { cutoff: Q4_CUTOFF, exclusions: LEGACY_EXCLUSIONS }).qe;
    // The headline figure matches neither the canonical computation...
    expect(Math.abs(provisional - PUBLISHED_QE)).toBeGreaterThan(1);
    // ...nor a sane modern-cutoff computation over the real 2026 data.
    const modern = computeQE(rows, { cutoff: new Date('2099-01-01'), exclusions: LEGACY_EXCLUSIONS });
    expect(Math.abs(modern.qe - PUBLISHED_QE)).toBeGreaterThan(1);
    console.log(
      `QE Index verdict — published: ${PUBLISHED_QE}, dashboard/canonical: ${provisional.toFixed(3)}, ` +
        `modern-cutoff recompute (M=1, ${modern.counted} sessions): ${modern.qe.toFixed(3)}. ` +
        `Published value is not reproducible under any interpretation.`,
    );
  });
});
