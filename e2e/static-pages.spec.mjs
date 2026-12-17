import { test, expect } from './helpers.mjs';

const list = (page) => page.locator('ul > li');

test('J-STATIC-DESTINATIONS: destinations are listed and link to travel help', async ({ page }) => {
  await page.goto('/destinations.html');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Falcon Destinations');
  await expect(list(page)).toHaveText(['Mumbai', 'Dubai', 'Singapore']);
  await page.getByRole('link', { name: 'Travel help' }).click();
  await expect(page).toHaveURL(/\/help\.html$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Travel help');
});

test('J-DESTINATIONS-FILTER: typing filters destinations and shows a safe no-match line', async ({ page }) => {
  await page.goto('/destinations.html');
  const box = page.locator('#destination-filter');
  const noMatch = page.locator('#no-match');
  const visible = list(page).filter({ visible: true });
  await expect(page.getByLabel('Find a destination')).toBeVisible();
  await expect(noMatch).toBeHidden();

  await box.fill('du');
  await expect(visible).toHaveText(['Dubai']);
  await box.fill('MUM');
  await expect(visible).toHaveText(['Mumbai']);
  await expect(noMatch).toBeHidden();

  await box.fill('<b>x</b>');
  await expect(visible).toHaveCount(0);
  await expect(noMatch).toBeVisible();
  await expect(noMatch).toHaveText('No destinations match "<b>x</b>"');
  await expect(noMatch.locator('b')).toHaveCount(0);

  await box.fill('');
  await expect(visible).toHaveText(['Mumbai', 'Dubai', 'Singapore']);
  await expect(noMatch).toBeHidden();
});

test('J-STATIC-HELP: the travel help page lists its tips', async ({ page }) => {
  await page.goto('/help.html');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Travel help');
  await expect(list(page)).toHaveCount(3);
});

test('J-STATIC-TEAM: the team page lists the team', async ({ page }) => {
  await page.goto('/team.html');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Falcon Team');
  await expect(list(page)).toHaveText([/Arjun Mehta/, /Priya Nair/, /Rohan Shah/]);
});

test('J-STATIC-CONTACT: the contact page shows the ops email', async ({ page }) => {
  await page.goto('/contact.html');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Contact Falcon');
  await expect(page.getByText('ops@falcon.example')).toBeVisible();
});

test('J-STATIC-FAQ: the FAQ answers questions and links back home', async ({ page }) => {
  await page.goto('/faq.html');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Frequently asked questions');
  expect(await page.getByRole('heading', { level: 2 }).count()).toBeGreaterThanOrEqual(3);
  await page.getByRole('link', { name: 'Back to home' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Falcon trips');
});
