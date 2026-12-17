import { test, expect, uniqueEmail, signIn, addTrip } from './helpers.mjs';

const items = (page) => page.locator('#trips li');

async function fillTrip(page, { destination = '', startDate = '', endDate = '', notes = '' }) {
  await page.getByPlaceholder('Destination').fill(destination);
  await page.locator('#startDate').fill(startDate);
  await page.locator('#endDate').fill(endDate);
  await page.getByPlaceholder('Notes').fill(notes);
  await page.getByRole('button', { name: 'Add trip' }).click();
}

test('J-TRIPS-LIST: the account page leads to my trips, sorted by start date', async ({ page }) => {
  await signIn(page, uniqueEmail('list'));
  await page.goto('/account');
  await page.getByRole('link', { name: 'My trips' }).click();
  await expect(page).toHaveURL(/\/trips$/);
  await expect(page.getByRole('heading', { name: 'My trips' })).toBeVisible();
  await expect(items(page)).toHaveCount(0);

  await addTrip(page, { destination: 'Later', startDate: '2031-01-01', endDate: '2031-01-02' });
  await addTrip(page, { destination: 'Sooner', startDate: '2030-01-01', endDate: '2030-01-02' });
  await page.reload();
  await expect(items(page)).toHaveText([/^Sooner \(2030-01-01 to 2030-01-02\)/, /^Later \(2031-01-01 to 2031-01-02\)/]);

  await page.getByRole('link', { name: 'Account' }).click();
  await expect(page).toHaveURL(/\/account$/);
});

test('J-TRIPS-COUNT: the trip count updates without reloading and is per user', async ({ page, browser, baseURL }) => {
  await signIn(page, uniqueEmail('count'));
  await page.goto('/trips');
  const count = page.locator('#trip-count');
  await expect(count).toHaveText('No trips yet');
  await fillTrip(page, { destination: 'One', startDate: '2030-01-01', endDate: '2030-01-02' });
  await expect(count).toHaveText('You have 1 trip');
  await fillTrip(page, { destination: 'Two', startDate: '2030-02-01', endDate: '2030-02-02' });
  await expect(count).toHaveText('You have 2 trips');
  await items(page).filter({ hasText: 'Two' }).getByRole('button', { name: 'Delete' }).click();
  await expect(count).toHaveText('You have 1 trip');

  const other = await browser.newContext({ baseURL });
  try {
    const otherPage = await other.newPage();
    await signIn(otherPage, uniqueEmail('countother'));
    await otherPage.goto('/trips');
    await expect(otherPage.locator('#trip-count')).toHaveText('No trips yet');
  } finally {
    await other.close();
  }
});

test('J-TRIPS-NEXT: the next upcoming trip is shown and updates without reloading', async ({ page }) => {
  await signIn(page, uniqueEmail('next'));
  await page.goto('/trips');
  const next = page.locator('#next-trip');
  await expect(next).toHaveText('No upcoming trips');
  await fillTrip(page, { destination: 'Past', startDate: '2020-01-01', endDate: '2020-01-02' });
  await expect(items(page)).toHaveCount(1);
  await expect(next).toHaveText('No upcoming trips');
  await fillTrip(page, { destination: '<b>x</b>', startDate: '2031-03-01', endDate: '2031-03-02' });
  await expect(next).toHaveText('Next trip: <b>x</b> on 2031-03-01');
  await fillTrip(page, { destination: 'Dubai', startDate: '2031-01-05', endDate: '2031-01-09' });
  await expect(next).toHaveText('Next trip: Dubai on 2031-01-05');
  await expect(page.locator('#next-trip b')).toHaveCount(0);
  await items(page).filter({ hasText: 'Dubai' }).getByRole('button', { name: 'Delete' }).click();
  await expect(next).toHaveText('Next trip: <b>x</b> on 2031-03-01');
  await page.reload();
  await expect(next).toHaveText('Next trip: <b>x</b> on 2031-03-01');
});

test('J-TRIPS-UPCOMING: only trips that have not started show an Upcoming badge', async ({ page }) => {
  await signIn(page, uniqueEmail('upcoming'));
  await addTrip(page, { destination: 'Past', startDate: '2020-01-01', endDate: '2020-01-02' });
  await addTrip(page, { destination: 'Future', startDate: '2031-01-01', endDate: '2031-01-02' });
  await page.goto('/trips');
  const badge = (name) => items(page).filter({ hasText: name }).locator('.badge-upcoming');
  await expect(items(page)).toHaveCount(2);
  await expect(badge('Past')).toHaveCount(0);
  await expect(badge('Future')).toHaveText('Upcoming');

  await fillTrip(page, { destination: 'Added', startDate: '2032-01-01', endDate: '2032-01-02' });
  await expect(items(page)).toHaveCount(3);
  await expect(badge('Added')).toHaveText('Upcoming');
  await expect(badge('Past')).toHaveCount(0);
});

test('J-TRIPS-ADD: adding a trip shows it in the list', async ({ page }) => {
  await signIn(page, uniqueEmail('add'));
  await page.goto('/trips');
  await fillTrip(page, { destination: 'Lisbon', startDate: '2030-06-01', endDate: '2030-06-05', notes: 'Team offsite' });
  await expect(items(page)).toHaveCount(1);
  await expect(items(page).first()).toContainText('Lisbon (2030-06-01 to 2030-06-05) Upcoming - Team offsite');
  await expect(page.getByRole('alert')).toHaveText('');
});

test('J-TRIPS-ADD: trip text is shown as text, never as HTML', async ({ page }) => {
  await signIn(page, uniqueEmail('escape'));
  await page.goto('/trips');
  await fillTrip(page, { destination: '<b>Bold</b>', startDate: '2030-06-01', endDate: '2030-06-02', notes: '<i>x</i>' });
  await expect(items(page).first()).toContainText('<b>Bold</b> (2030-06-01 to 2030-06-02) Upcoming - <i>x</i>');
  await expect(page.locator('#trips b, #trips i')).toHaveCount(0);
});

// There is no edit form: editing is PATCH /api/trips/:id, and the trips page shows the result.
test('J-TRIPS-EDIT: an edited trip shows its new details; an invalid edit changes nothing', async ({ page }) => {
  await signIn(page, uniqueEmail('edit'));
  const trip = await addTrip(page, { destination: 'Paris' });
  const ok = await page.request.patch(`/api/trips/${trip.id}`, { data: { destination: 'Oslo', notes: 'Moved' } });
  expect(ok.status()).toBe(200);
  const bad = await page.request.patch(`/api/trips/${trip.id}`, { data: { endDate: '2030-04-01' } });
  expect(bad.status()).toBe(400);
  expect((await bad.json()).error).toBe('End date must not be before start date');
  await page.goto('/trips');
  await expect(items(page)).toHaveCount(1);
  await expect(items(page).first()).toContainText('Oslo (2030-05-01 to 2030-05-10) Upcoming - Moved');
});

test('J-TRIPS-DELETE: deleting a trip removes only that trip', async ({ page }) => {
  await signIn(page, uniqueEmail('delete'));
  await addTrip(page, { destination: 'Keep', startDate: '2030-01-01', endDate: '2030-01-02' });
  await addTrip(page, { destination: 'Remove', startDate: '2030-02-01', endDate: '2030-02-02' });
  await page.goto('/trips');
  await items(page).filter({ hasText: 'Remove' }).getByRole('button', { name: 'Delete' }).click();
  await expect(items(page)).toHaveCount(1);
  await expect(items(page).first()).toContainText('Keep');
});

test('J-TRIPS-VALIDATION: invalid trips show an error and are not saved', async ({ page }) => {
  await signIn(page, uniqueEmail('valid'));
  await page.goto('/trips');
  const cases = [
    [{ destination: '', startDate: '2030-06-01', endDate: '2030-06-02' }, 'Destination must be 1-80 characters'],
    [{ destination: 'Rome' }, 'Start date must be a real date (YYYY-MM-DD)'],
    [{ destination: 'Rome', startDate: '2030-06-01' }, 'End date must be a real date (YYYY-MM-DD)'],
    [{ destination: 'Rome', startDate: '2030-06-05', endDate: '2030-06-01' }, 'End date must not be before start date'],
  ];
  for (const [trip, message] of cases) {
    await fillTrip(page, trip);
    await expect(page.getByRole('alert')).toHaveText(message);
  }
  await page.reload();
  await expect(items(page)).toHaveCount(0);
});

test('J-TRIPS-LIMIT: a user cannot save more than 20 trips', async ({ page }) => {
  await signIn(page, uniqueEmail('limit'));
  for (let i = 0; i < 20; i++) await addTrip(page, { destination: `Trip ${i}` });
  await page.goto('/trips');
  await fillTrip(page, { destination: 'One too many', startDate: '2030-06-01', endDate: '2030-06-02' });
  await expect(page.getByRole('alert')).toHaveText('You can save at most 20 trips');
  await expect(items(page)).toHaveCount(20);
});

test("J-TRIPS-PRIVACY: a user never sees or changes another user's trips", async ({ page, browser, baseURL }) => {
  await signIn(page, uniqueEmail('owner'));
  const trip = await addTrip(page, { destination: 'Private' });

  const other = await browser.newContext({ baseURL });
  try {
    const otherPage = await other.newPage();
    await signIn(otherPage, uniqueEmail('other'));
    await otherPage.goto('/trips');
    await expect(otherPage.getByRole('heading', { name: 'My trips' })).toBeVisible();
    await expect(items(otherPage)).toHaveCount(0);
    expect((await otherPage.request.get(`/api/trips/${trip.id}`)).status()).toBe(404);
    expect((await otherPage.request.patch(`/api/trips/${trip.id}`, { data: { destination: 'Hacked' } })).status()).toBe(404);
    expect((await otherPage.request.delete(`/api/trips/${trip.id}`)).status()).toBe(404);
  } finally {
    await other.close();
  }

  await page.goto('/trips');
  await expect(items(page)).toHaveCount(1);
  await expect(items(page).first()).toContainText('Private');
});
