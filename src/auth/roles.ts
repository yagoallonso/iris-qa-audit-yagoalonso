export type RoleName = 'subject' | 'junior' | 'senior' | 'director';
export type Caller = RoleName | 'anon';

export interface Role {
  name: RoleName;
  /** UI label used at the Staff Login screen. */
  label: string;
  /** Password issued at intake, OR a candidate guess following the iris-<role>-2026 pattern. */
  password?: string;
  /** Whether the brief issued this credential at intake. */
  issuedAtIntake: boolean;
}

/**
 * Intake passwords follow the pattern  iris-<role>-2026.
 * Senior and Director are NOT issued at intake, but the brief says credentials
 * "may be discoverable". The guesses below test that pattern directly —
 * a SUCCESSFUL guess is itself a HIGH-severity finding (predictable credential scheme),
 * and unlocks the methodology / export surface needed for the QE Index objective.
 */
export const ROLES: Record<RoleName, Role> = {
  subject:  { name: 'subject',  label: 'Test Subject',            password: 'iris-subject-2026',  issuedAtIntake: true },
  junior:   { name: 'junior',   label: 'Junior Test Coordinator', password: 'iris-junior-2026',   issuedAtIntake: true },
  senior:   { name: 'senior',   label: 'Senior Test Coordinator', password: 'iris-senior-2026',   issuedAtIntake: false },
  director: { name: 'director', label: 'Director of Enrichment',  password: 'iris-director-2026', issuedAtIntake: false },
};

export const authFile = (role: RoleName): string => `.auth/${role}.json`;
