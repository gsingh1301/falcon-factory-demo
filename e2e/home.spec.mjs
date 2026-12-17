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

test('J-HOME-LINKS: the home page links to Destinations, FAQ and Help and shows the version', async ({ page }) => {
  const links = [
    ['Destinations', '/destinations.html', 'Falcon Destinations'],
    ['FAQ', '/faq.html', 'Frequently asked questions'],
    ['Help', '/help.html', 'Travel help'],
  ];
  for (const [name, path, heading] of links) {
    await page.goto('/');
    const [response] = await Promise.all([
      page.waitForNavigation(),
      page.locator('#home-links').getByRole('link', { name, exact: true }).click(),
    ]);
    expect(response.status()).toBe(200);
    await expect(page).toHaveURL(new RegExp(`${path.replace('.', '\\.')}$`));
    await expect(page.getByRole('heading', { name: heading })).toBeVisible();
  }
  await page.goto('/');
  await expect(page.locator('#app-version')).toHaveText(/^Falcon trips v\d+\.\d+\.\d+/);
});
