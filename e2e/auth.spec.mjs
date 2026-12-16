import { test, expect, PASSWORD, uniqueEmail, signUp, signIn } from './helpers.mjs';

async function submitLogin(page, email, password) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await Promise.all([page.waitForResponse('**/api/auth/login'), page.getByRole('button', { name: 'Sign in' }).click()]);
}

test('J-AUTH-SIGNUP: a new user signs up and lands on their account page', async ({ page }) => {
  const email = uniqueEmail('signup');
  await page.goto('/signup.html');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign up' }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByText(`Signed in as ${email}`)).toBeVisible();
});

test('J-AUTH-SIGNUP: signing up with a registered email shows an error', async ({ page }) => {
  const email = await signUp(page, uniqueEmail('dup'));
  await page.goto('/signup.html');
  await page.getByLabel('Email').fill(email.toUpperCase());
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign up' }).click();
  await expect(page.getByRole('alert')).toHaveText('Email already registered');
  await expect(page).toHaveURL(/\/signup\.html$/);
  await page.getByRole('link', { name: 'Already have an account? Sign in' }).click();
  await expect(page).toHaveURL(/\/login\.html$/);
});

test('J-AUTH-LOGIN: a registered user signs in; a wrong password shows an error', async ({ page }) => {
  const email = await signUp(page, uniqueEmail('login'));
  await page.goto('/login.html');
  await submitLogin(page, email, 'wrong-password');
  await expect(page.getByRole('alert')).toHaveText('Invalid email or password');
  await expect(page).toHaveURL(/\/login\.html$/);
  await submitLogin(page, email, PASSWORD);
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByText(`Signed in as ${email}`)).toBeVisible();
});

test('J-AUTH-LOGIN: the sign-in page links to sign up', async ({ page }) => {
  await page.goto('/login.html');
  await page.getByRole('link', { name: 'Need an account? Sign up' }).click();
  await expect(page).toHaveURL(/\/signup\.html$/);
  await expect(page.getByRole('heading', { name: 'Sign up' })).toBeVisible();
});

test('J-AUTH-LOGOUT: signing out ends the session', async ({ page }) => {
  await signIn(page, uniqueEmail('logout'));
  await page.goto('/account');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login\.html$/);
  await page.goto('/account');
  await expect(page).toHaveURL(/\/login\.html$/);
});

test('J-AUTH-GUARD: signed-out visitors are sent to sign in', async ({ page }) => {
  for (const path of ['/account', '/trips']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login\.html$/);
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  }
});

test('J-AUTH-LOCKOUT: five wrong passwords lock the account, even for the right password', async ({ page }) => {
  const email = await signUp(page, uniqueEmail('lockout'));
  await page.goto('/login.html');
  for (let i = 0; i < 5; i++) {
    await submitLogin(page, email, 'wrong-password');
    await expect(page.getByRole('alert')).toHaveText('Invalid email or password');
  }
  await submitLogin(page, email, PASSWORD);
  await expect(page.getByRole('alert')).toHaveText('Too many failed attempts. Try again later.');
  await expect(page).toHaveURL(/\/login\.html$/);
});

test('J-AUTH-ACCOUNT-NAV: the account page welcomes the user and links home and to trips', async ({ page }) => {
  const email = await signIn(page, uniqueEmail('nav'));
  const name = email.split('@')[0];
  await page.goto('/account');
  await expect(page.locator('#welcome')).toHaveText(`Welcome back, ${name}`);
  const nav = page.locator('#account-nav');
  await expect(nav.getByRole('link', { name: 'Home', exact: true })).toHaveAttribute('href', '/');
  await expect(nav.getByRole('link', { name: 'Trips', exact: true })).toHaveAttribute('href', '/trips');
  const [home] = await Promise.all([page.waitForResponse((r) => new URL(r.url()).pathname === '/'), nav.getByRole('link', { name: 'Home', exact: true }).click()]);
  expect(home.status()).toBe(200);
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/account');
  const [trips] = await Promise.all([page.waitForResponse((r) => new URL(r.url()).pathname === '/trips'), nav.getByRole('link', { name: 'Trips', exact: true }).click()]);
  expect(trips.status()).toBe(200);
  await expect(page.getByRole('heading', { name: 'My trips' })).toBeVisible();
});
