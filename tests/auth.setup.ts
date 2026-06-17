import { test as setup } from '@playwright/test';
import fs from 'node:fs';
import { ROLES, authFile } from '../src/auth/roles';
import { BASE_URL, CASE_TOKEN } from '../src/config';

// Real login flow (discovered via network inspection):
//   The SPA only mounts at / — /login is a client-side route, so we must navigate
//   from the home page rather than going to /login directly.
//
//   POST /api/auth/login  body: role_id=…&password=…
//   → sets cookie iris_role_session, redirects to /admin
//
// Element IDs confirmed against the live page:
//   #case-token-input  (stores token in localStorage for the SPA)
//   #role-select       (values: test_subject | junior_coordinator | senior_coordinator | director)
//   #password-input
//   button "Sign in"

fs.mkdirSync('.auth', { recursive: true });

for (const role of Object.values(ROLES)) {
  setup(`authenticate: ${role.name}`, async ({ page }) => {
    const result = await tryLogin(page, role.label, role.password);

    if (!role.issuedAtIntake) {
      // Senior/Director were NOT issued credentials. Logging the outcome is intentional:
      // success here = a finding (guessable creds). Do not fail the suite either way.
      console.log(`[creds] guessed login as ${role.name}: ${result ? 'SUCCEEDED (FINDING!)' : 'rejected'}`);
    }

    await page.context().storageState({ path: authFile(role.name) });
  });
}

async function tryLogin(
  page: import('@playwright/test').Page,
  label: string,
  password?: string,
): Promise<boolean> {
  if (!password) return false;
  try {
    // The SPA is only served at /; /login is a client-side route.
    // Navigate to home and follow the Staff Login nav link.
    await page.goto(BASE_URL);
    const staffLoginLink = page.locator('a', { hasText: /staff\s*login/i });
    // Wait for the nav link rather than networkidle — avoids blocking on SPA polling.
    await staffLoginLink.waitFor({ state: 'visible' });
    await staffLoginLink.click();

    // Wait for the login form to mount.
    await page.locator('#case-token-input').waitFor({ state: 'visible' });

    // Fill the case token (stored in localStorage by the SPA to scope API calls).
    await page.locator('#case-token-input').fill(CASE_TOKEN.trim());

    // Select the role via the <select id="role-select"> option label.
    await page.locator('#role-select').selectOption({ label });

    // Fill the password and submit.
    await page.locator('#password-input').fill(password);
    await page.getByRole('button', { name: /sign\s*in/i }).click();

    // Successful login redirects to /admin.
    // Use a short timeout so failed-cred roles don't block the suite.
    await page.waitForURL(url => !url.pathname.includes('/login'), { timeout: 10_000 });
    return true;
  } catch {
    return false;
  }
}
