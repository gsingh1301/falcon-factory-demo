import { test, expect, uniqueEmail, signIn } from './helpers.mjs';

test('J-HOME: the home page loads with its Trips link', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Falcon trips');
  await expect(page.getByRole('link', { name: 'Trips' })).toBeVisible();
});

// Known bug LOG-22: the link points at /trips.html (404) instead of /trips. test.fail passes while the
// bug is there; the PR that fixes it must delete the `.fail` (the suite reports the fixed test until then).
test.fail('J-HOME-TRIPS-LINK: the home page Trips link opens my trips', async ({ page }) => {
  await signIn(page, uniqueEmail('home'));
  await page.goto('/');
  await page.getByRole('link', { name: 'Trips' }).click();
  await expect(page).toHaveURL(/\/trips$/);
  await expect(page.getByRole('heading', { name: 'My trips' })).toBeVisible();
});
