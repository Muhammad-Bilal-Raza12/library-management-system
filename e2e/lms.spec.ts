import { test, expect, Page } from '@playwright/test';

const API_BASE = process.env.E2E_API_URL || 'http://localhost:4000/api';

function trackConsoleErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      errors.push(`console.error: ${msg.text()}`);
    }
  });
  page.on('pageerror', (err) => {
    errors.push(`pageerror: ${err.message}`);
  });
  return errors;
}

async function loginAs(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

test.describe('Alder & Oak Municipal Library — End-to-End Acceptance Suite', () => {
  test('1. Guest catalog search, filter, book detail copies, and zero console errors', async ({
    page,
  }) => {
    const errors = trackConsoleErrors(page);

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    await page.goto('/catalog');
    await expect(page.getByRole('heading', { name: /Library Catalog/i })).toBeVisible();

    // Search for a seeded real title
    const searchInput = page.getByPlaceholder(/Title, author, ISBN/i);
    await searchInput.fill('Designing Data-Intensive');
    await page.getByRole('button', { name: 'Search' }).click();
    await expect(page.getByRole('link', { name: /Designing Data-Intensive Applications/i }).first()).toBeVisible();

    // Open book detail and verify physical copies table
    await page.getByRole('link', { name: /Designing Data-Intensive Applications/i }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: /Designing Data-Intensive Applications/i })).toBeVisible();
    await expect(page.getByText(/AOML-/i).first()).toBeVisible();

    expect(errors, `Unexpected console/page errors: ${errors.join('; ')}`).toEqual([]);
  });

  test('2. Member login shows due-dates-first dashboard, reservations, and fines', async ({
    page,
  }) => {
    const errors = trackConsoleErrors(page);

    await loginAs(page, 'amina.siddiqui@example.org', 'MemberPass123!');
    await page.waitForURL('**/dashboard');
    await expect(page.getByRole('heading', { name: /My Loans/i })).toBeVisible();

    // Navigate to Reservations and Fines
    await page.goto('/reservations');
    await expect(page.getByRole('heading', { name: /Reservations/i })).toBeVisible();

    await page.goto('/fines');
    await expect(page.getByRole('heading', { name: /Fines/i })).toBeVisible();

    expect(errors, `Unexpected console/page errors: ${errors.join('; ')}`).toEqual([]);
  });

  test('3. Librarian issues and returns a book using keyboard only in under 15 seconds', async ({
    page,
    request,
  }) => {
    const errors = trackConsoleErrors(page);

    // Find an available copy barcode from the live catalog API
    const catalogRes = await request.get(`${API_BASE}/books?available=true&limit=5`);
    expect(catalogRes.ok()).toBeTruthy();
    const catalogJson = await catalogRes.json();
    const firstBookId = catalogJson.data[0].id;
    const detailRes = await request.get(`${API_BASE}/books/${firstBookId}`);
    const detailJson = await detailRes.json();
    const availableCopy = detailJson.data.copies.find(
      (c: { status: string; barcode: string }) => c.status === 'available',
    );
    expect(availableCopy).toBeTruthy();
    const barcode: string = availableCopy.barcode;

    await loginAs(page, 'nadia.farooq@alderoaklibrary.org', 'LibrarianPass123!');
    await page.waitForURL('**/desk');
    await expect(page.getByRole('heading', { name: 'Circulation Desk' })).toBeVisible();

    const startTime = Date.now();

    // Keyboard-only issue: member input is auto-focused on load
    await page.locator('#desk-member-no').focus();
    await page.keyboard.type('MEM-2025-0001');
    await page.keyboard.press('Tab');
    await page.keyboard.type(barcode);
    await page.keyboard.press('Enter');

    await expect(page.getByText(/Issued:/i)).toBeVisible({ timeout: 5000 });

    // Keyboard-only switch to Return mode via Alt+2 and check in the same copy
    await page.keyboard.press('Alt+2');
    await expect(page.locator('#desk-return-barcode')).toBeFocused();
    await page.keyboard.type(barcode);
    await page.keyboard.press('Enter');

    await expect(page.getByText(/Returned:/i)).toBeVisible({ timeout: 5000 });

    const elapsedMs = Date.now() - startTime;
    console.log(`Keyboard-only issue + return completed in ${elapsedMs}ms`);
    expect(elapsedMs).toBeLessThan(15_000);

    expect(errors, `Unexpected console/page errors: ${errors.join('; ')}`).toEqual([]);

    // Blocked member check: Daniel Okafor has $14 unpaid fine (> $10 threshold) — expects HTTP 409
    await page.keyboard.press('Alt+1');
    await page.locator('#desk-member-no').fill('MEM-2024-0042');
    await page.locator('#desk-issue-barcode').fill(barcode);
    await page.keyboard.press('Enter');
    await expect(page.getByText(/Issue blocked/i)).toBeVisible();
    await expect(page.getByText(/unpaid fines/i)).toBeVisible();
  });

  test('4. Admin settings, audit log, and reports CSV export', async ({ page }) => {
    const errors = trackConsoleErrors(page);

    await loginAs(page, 'tariq.mahmood@alderoaklibrary.org', 'AdminPass123!');
    await page.waitForURL('**/admin');
    await expect(page.getByRole('heading', { name: /Administration/i })).toBeVisible();
    await expect(page.getByText(/Audit Log/i).first()).toBeVisible();

    await page.goto('/reports');
    await expect(page.getByRole('heading', { name: /Reports/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /Export CSV/i }).first()).toBeVisible();

    expect(errors, `Unexpected console/page errors: ${errors.join('; ')}`).toEqual([]);
  });

  test('5. Responsive layout (360px and 1440px) has zero horizontal overflow', async ({ page }) => {
    const errors = trackConsoleErrors(page);

    for (const width of [360, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      for (const route of ['/', '/catalog', '/login']) {
        await page.goto(route);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
        );
        expect(overflow, `Horizontal overflow detected on ${route} at ${width}px`).toBe(false);
      }
    }

    expect(errors, `Unexpected console/page errors: ${errors.join('; ')}`).toEqual([]);
  });
});
