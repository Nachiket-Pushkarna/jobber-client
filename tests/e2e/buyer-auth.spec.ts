import { expect, test } from '@playwright/test';

const buyer = {
  id: 42,
  username: 'E2E Buyer',
  email: 'buyer@example.test',
  emailVerified: 1,
  profilePicture: 'https://example.test/buyer.jpg',
  country: 'India'
};

test('shows a gateway sign-in error in the browser', async ({ page }) => {
  await page.route('**/api/gateway/v1/**', async (route) => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname.endsWith('/auth/currentuser')) {
      await route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Unauthorized' }) });
      return;
    }
    if (pathname.endsWith('/auth/signin')) {
      await route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Invalid credentials' }) });
      return;
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({}) });
  });

  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Hire expert freelancers/ })).toBeVisible();
  await page.getByText('Sign In', { exact: true }).click();
  await page.getByLabel('Email or username').fill('wrong-user');
  await page.getByLabel('Password').fill('wrong-password');
  await page.getByRole('button', { name: 'LOGIN' }).click();

  await expect(page.getByRole('alert')).toContainText('Invalid credentials');
});

test('signs in, loads the buyer account, and opens its active orders page', async ({ page }) => {
  let isSignedIn = false;
  let receivedCredentials: unknown;

  await page.route('**/api/gateway/v1/**', async (route) => {
    const request = route.request();
    const pathname = decodeURIComponent(new URL(request.url()).pathname);

    if (pathname.endsWith('/auth/currentuser')) {
      await route.fulfill({
        status: isSignedIn ? 200 : 401,
        contentType: 'application/json',
        body: JSON.stringify(isSignedIn ? { user: buyer } : { message: 'Unauthorized' })
      });
      return;
    }
    if (pathname.endsWith('/auth/signin')) {
      receivedCredentials = request.postDataJSON();
      isSignedIn = true;
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: buyer }) });
      return;
    }
    if (pathname.endsWith('/buyer/username')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ buyer: { _id: 'buyer-42', ...buyer } }) });
      return;
    }
    if (pathname.includes('/seller/username/')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ seller: null }) });
      return;
    }
    if (pathname.endsWith('/seller/random/10')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ sellers: [] }) });
      return;
    }
    if (pathname.includes('/gig/category/') || pathname.includes('/gig/top/')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ gigs: [] }) });
      return;
    }
    if (pathname.includes('/order/notification/')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ notifications: [] }) });
      return;
    }
    if (pathname.endsWith('/order/buyer/buyer-42')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ orders: [] }) });
      return;
    }

    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({}) });
  });

  await page.goto('/');
  await page.getByText('Sign In', { exact: true }).click();
  await page.getByLabel('Email or username').fill('E2E Buyer');
  await page.getByLabel('Password').fill('correct-test-password');
  await page.getByRole('button', { name: 'LOGIN' }).click();

  await expect(page.getByRole('link', { name: 'Orders' })).toBeVisible();
  expect(receivedCredentials).toEqual({ username: 'E2E Buyer', password: 'correct-test-password' });
  await page.getByRole('link', { name: 'Orders' }).click();
  await expect(page.getByText('Manage Orders', { exact: true })).toBeVisible();
  await expect(page.getByText('No active orders to show.')).toBeVisible();
  await expect(page).toHaveURL(/\/users\/e2e%20buyer\/buyer-42\/orders$/i);
});
