import { test, expect, uniqueEmail, signIn } from './helpers.mjs';

test('J-HOME: the home page loads with its Trips link', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Falcon trips');
  await expect(page.getByRole('link', { name: 'Trips' })).toBeVisible();
});

test('J-HOME-TRIPS-LINK: the home page Trips link opens my trips', async ({ page }) => {
  await signIn(page, uniqueEmail('home'));
  await page.goto('/');
  await page.getByRole('link', { name: 'Trips' }).click();
  await expect(page).toHaveURL(/\/trips$/);
  await expect(page.getByRole('heading', { name: 'My trips' })).toBeVisible();
});
