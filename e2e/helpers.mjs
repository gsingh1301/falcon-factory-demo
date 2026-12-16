import { randomUUID } from 'node:crypto';
import { test as base, expect } from '@playwright/test';

// Every test fails on an uncaught error in the page's own scripts.
export const test = base.extend({
  page: async ({ page }, use) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await use(page);
    expect(errors, 'uncaught errors in the page').toEqual([]);
  },
});
export { expect };

export const PASSWORD = 'e2e-password-1';
export const uniqueEmail = (tag = 'user') => `e2e+${tag}-${randomUUID().slice(0, 8)}@example.com`;

// page.request shares the browser context's cookies, so signIn leaves the page signed in.
export async function signUp(page, email = uniqueEmail()) {
  const res = await page.request.post('/api/auth/signup', { data: { email, password: PASSWORD } });
  expect(res.status()).toBe(201);
  return email;
}

export async function signIn(page, email = uniqueEmail()) {
  await signUp(page, email);
  const res = await page.request.post('/api/auth/login', { data: { email, password: PASSWORD } });
  expect(res.status()).toBe(200);
  return email;
}

export async function addTrip(page, trip) {
  const res = await page.request.post('/api/trips', { data: { startDate: '2030-05-01', endDate: '2030-05-10', ...trip } });
  expect(res.status()).toBe(201);
  return res.json();
}
