import { expect, test } from '@playwright/test';
import {
  activeOrder,
  buyer,
  cancelledOrder,
  completedOrder,
  gig,
  mockGateway,
  seller,
  sellerUser,
  signInAs
} from './support';

test('public landing page can search and see results', async ({ page }) => {
  await mockGateway(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Hire expert freelancers/ })).toBeVisible();

  const heroSearch = page.locator('form').filter({ has: page.getByPlaceholder('Search') });
  const searchInput = page.getByPlaceholder('Search');
  await searchInput.fill('React landing page');
  await expect(searchInput).toHaveValue('React landing page');
  await heroSearch.getByRole('button').click();

  // This assertion checks both the search navigation and that its destination is a real route.
  await expect(page).toHaveURL(/\/search\/gigs\?query=React\+landing\+page$/);
  await expect(page.getByText('1 services available')).toBeVisible();
  await expect(page.getByText(gig.basicDescription)).toBeVisible();
});

test('signed-in header search opens the search results route', async ({ page }) => {
  await mockGateway(page);
  await signInAs(page);
  const search = page.locator('input[name="search"]:visible').last();
  await search.fill('React landing page');
  await search.press('Enter');

  await expect(page).toHaveURL(/\/search\/gigs\?query=React\+landing\+page$/);
  await expect(page.getByText('1 services available')).toBeVisible();
  await expect(page.getByText(gig.basicDescription)).toBeVisible();
});

test('home category shortcuts open a category results page', async ({ page }) => {
  await mockGateway(page);
  await page.goto('/');
  await page.locator('a[href="/categories/graphics-design"]').click();

  await expect(page).toHaveURL(/^http:\/\/127\.0\.0\.1:3000\/categories\/graphics-design$/);
  await expect(page.getByText('services available')).toBeVisible();
});

test('sign-up modal moves from account details to profile setup', async ({ page }) => {
  await mockGateway(page);
  await page.goto('/');
  await page.getByText('Sign Up', { exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Join Jobber' })).toBeVisible();

  await page.getByLabel('Username').fill('e2e-new-user');
  await page.getByLabel('Email').fill('e2e-new-user@example.test');
  await page.getByLabel('Password').fill('valid-e2e-pass-123');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('Profile Picture', { exact: true })).toBeVisible();
});

test('email verification and password recovery pages handle missing and valid tokens', async ({ page }) => {
  await mockGateway(page);

  await page.goto('/confirm_email');
  await expect(page.getByText(/verification link is missing its token/i)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Continue to Home' })).toBeVisible();

  await page.goto('/confirm_email?v_token=e2e-valid-token');
  await expect(page.getByText('Email verified successfully.')).toBeVisible();

  await page.goto('/reset_password?token=e2e-valid-token');
  await page.getByLabel('New password', { exact: true }).fill('newpass123');
  await page.getByLabel('Confirm new password').fill('newpass123');
  await page.getByRole('button', { name: /reset password/i }).click();
  await expect(page.getByText('Password reset successfully.')).toBeVisible();
});

test('forgot password can be submitted from sign-in', async ({ page }) => {
  await mockGateway(page, { failSignIn: true });
  await page.goto('/');
  await page.getByText('Sign In', { exact: true }).click();
  await page.getByText('Forgot Password?').click();
  await expect(page.getByRole('heading', { name: 'Forgot Password' })).toBeVisible();
  await page.getByPlaceholder('Enter email').fill('buyer@example.test');
  await page.getByRole('button', { name: /send reset link/i }).click();
  await expect(page.getByText(/password reset email will be sent/i)).toBeVisible();
});

test('buyer can switch order tabs and open an order activity page', async ({ page }) => {
  await mockGateway(page, { buyerOrders: [activeOrder, completedOrder, cancelledOrder] });
  await signInAs(page);
  await page.goto(`/users/${encodeURIComponent(buyer.username)}/buyer-42/orders`);

  await expect(page.getByText('React Landing Page', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: /Completed/ }).click();
  await expect(page.getByRole('link', { name: 'React Landing Page' })).toHaveAttribute('href', '/orders/JOE2E000002/activities');
  await page.getByRole('link', { name: /Cancelled/ }).click();
  await expect(page.getByText('cancelled orders')).toBeVisible();
  await page.getByRole('link', { name: /Active/ }).click();
  await page.getByRole('link', { name: 'React Landing Page' }).click();

  await expect(page).toHaveURL(/\/orders\/JOE2E000001\/activities$/);
  await expect(page.getByText('Your order details')).toBeVisible();
  await expect(page.getByText('You placed the order')).toBeVisible();
  await expect(page.getByText('We notified Avi Rawat about your order.')).toBeVisible();
  await expect(page.getByText('Total price')).toBeVisible();
});

test('seller dashboard tabs show active gigs and active orders', async ({ page }) => {
  await mockGateway(page, { initialUser: 'seller', sellerOrders: [activeOrder] });
  await signInAs(page, sellerUser.username);
  await page.goto(`/avi-rawat/${seller._id}/seller_dashboard`);

  await expect(page.getByText('ACTIVE GIGS', { exact: true })).toBeVisible();
  await page.getByText('ACTIVE ORDERS', { exact: true }).click();
  await expect(page.getByRole('link', { name: 'View' })).toHaveAttribute('href', '/orders/JOE2E000001/activities');
});

test('seller can filter active, completed, and cancelled orders', async ({ page }) => {
  await mockGateway(page, { initialUser: 'seller', sellerOrders: [activeOrder, completedOrder, cancelledOrder] });
  await signInAs(page, sellerUser.username);
  await page.goto(`/avi-rawat/${seller._id}/manage_orders`);

  await expect(page.getByText('Manage Orders', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'React Landing Page' })).toHaveAttribute('href', '/orders/JOE2E000001/activities');
  await page.getByRole('link', { name: /Completed/ }).click();
  await expect(page.getByRole('link', { name: 'React Landing Page' })).toHaveAttribute('href', '/orders/JOE2E000002/activities');
  await page.getByRole('link', { name: /Cancelled/ }).click();
  await expect(page.getByRole('link', { name: 'React Landing Page' })).toHaveAttribute('href', '/orders/JOE2E000003/activities');
});

test('gig search, gig details, and seller profile are navigable', async ({ page }) => {
  await mockGateway(page);
  await signInAs(page);
  await page.goto('/search/gigs?query=react');
  await expect(page.getByText('1 services available')).toBeVisible();
  await page.getByRole('link', { name: 'Gig cover image' }).click();

  await expect(page).toHaveURL(/\/gig\/.*\/view$/);
  await expect(page.getByRole('heading', { name: gig.title })).toBeVisible();
  await expect(page.getByText('About The Seller')).toBeVisible();
  await page.getByRole('link', { name: seller.username }).click();
  await expect(page).toHaveURL(new RegExp(`/seller_profile/.*${seller._id}/view$`));
  await expect(page.getByText('@avi rawat')).toBeVisible();
});

test('buyer can proceed from gig details to checkout and see the price breakdown', async ({ page }) => {
  await mockGateway(page, { disableStripe: true });
  await signInAs(page);
  await page.goto(`/gig/${encodeURIComponent(seller.username)}/${encodeURIComponent(gig.title)}/${seller._id}/${gig.id}/view`);
  await expect(page.getByRole('heading', { name: gig.title })).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(page).toHaveURL(/\/gig\/checkout\/gig-99\?offer=/);
  await expect(page.getByText('Payment', { exact: true })).toBeVisible();
  await expect(page.getByText('Service fee', { exact: true })).toBeVisible();
  await expect(page.getByText('$2.75')).toBeVisible();
  await expect(page.getByText('$52.75')).toBeVisible();
});

test('buyer submits requirements and starts the paid order', async ({ page }) => {
  await mockGateway(page);
  await signInAs(page);
  const offer = {
    gigTitle: gig.basicTitle,
    description: gig.basicDescription,
    price: 50,
    deliveryInDays: 2,
    oldDeliveryDate: '2026-12-05T00:00:00.000Z',
    newDeliveryDate: '2026-12-05T00:00:00.000Z',
    accepted: true,
    cancelled: false
  };
  await page.goto(`/gig/order/requirement/${gig.id}?offer=${encodeURIComponent(JSON.stringify(offer))}&order_date=2026-12-03&payment_intent=pi_e2e12345`);
  await expect(page.getByText('Thank you for your purchase')).toBeVisible();
  await page.getByPlaceholder('Write a brief description...').fill('Please use the supplied brand colors.');

  const createOrder = page.waitForRequest((request) => request.method() === 'POST' && request.url().endsWith('/api/gateway/v1/order'));
  await page.getByRole('button', { name: 'Start Order' }).click();
  const orderRequest = await createOrder;
  const submittedOrder = orderRequest.postDataJSON();

  expect(submittedOrder.buyerUsername).toBe(buyer.username);
  expect(submittedOrder.sellerUsername).toBe(seller.username);
  expect(submittedOrder.paymentIntent).toBe('pi_e2e12345');
  expect(submittedOrder.requirements).toBe('Please use the supplied brand colors.');
  await expect(page).toHaveURL(/\/orders\/JO\d+\/activities$/);
  await expect(page.getByText('You placed the order')).toBeVisible();
});

test('seller requests a delivery extension with a reason and added days', async ({ page }) => {
  await mockGateway(page, { initialUser: 'seller' });
  await signInAs(page, sellerUser.username);
  await page.goto(`/orders/${activeOrder.orderId}/activities`);
  await page.getByText('Extend delivery date', { exact: true }).click();
  await expect(page.getByText('Request: Extend delivery date')).toBeVisible();
  await page.getByRole('button', { name: 'Select number of days' }).click();
  await page.locator('li').filter({ hasText: /^1$/ }).click();
  await page.locator('textarea[name="description"]').fill('I need one more day to complete the requested revisions.');

  const extensionRequest = page.waitForRequest((request) => request.method() === 'PUT' && request.url().includes('/order/extension/'));
  await page.getByRole('button', { name: 'Send Request' }).click();
  const request = await extensionRequest;
  const body = request.postDataJSON();
  expect(body.days).toBe(1);
  expect(body.reason).toBe('I need one more day to complete the requested revisions.');
  expect(body.newDate).toBeTruthy();
  await expect(page.getByText('Request: Extend delivery date')).toHaveCount(0);
});

test('seller uploads and sends a delivery', async ({ page }) => {
  await mockGateway(page, { initialUser: 'seller' });
  await signInAs(page, sellerUser.username);
  await page.goto(`/orders/${activeOrder.orderId}/activities`);
  await page.getByRole('button', { name: 'Deliver Now' }).click();
  await expect(page.getByText('Deliver your work')).toBeVisible();
  await page.getByPlaceholder('Add a response to buyer...').fill('The landing page is ready for review.');
  await page.locator('input[name="chatFile"]').setInputFiles({
    name: 'delivery.png',
    mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/Xv8AAAAASUVORK5CYII=', 'base64')
  });

  const deliveryRequest = page.waitForRequest((request) => request.method() === 'PUT' && request.url().includes('/order/deliver-order/'));
  await page.getByRole('button', { name: 'Deliver', exact: true }).click();
  const request = await deliveryRequest;
  const body = request.postDataJSON();
  expect(body.message).toBe('The landing page is ready for review.');
  expect(body.fileName).toBe('delivery.png');
  await expect(page.getByText('Order delivered successfully.')).toBeVisible();
});

test('buyer can submit a review after an order is completed', async ({ page }) => {
  await mockGateway(page, { order: completedOrder });
  await signInAs(page);
  await page.goto(`/orders/${completedOrder.orderId}/activities`);
  await expect(page.getByText('Ready to review the seller?')).toBeVisible();
  await page.getByRole('button', { name: 'Leave a Review' }).click();
  await expect(page.getByRole('heading', { name: 'Review Seller' })).toBeVisible();
  await page.locator('.absolute.flex.text-orange-400 svg').nth(4).click();
  await page.getByPlaceholder('What was it like working with the seller?').fill('Clear communication and great work.');

  const reviewRequest = page.waitForRequest((request) => request.method() === 'POST' && request.url().endsWith('/api/gateway/v1/review'));
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  const request = await reviewRequest;
  expect(request.postDataJSON()).toMatchObject({
    orderId: completedOrder.orderId,
    reviewerUsername: buyer.username,
    rating: 5,
    review: 'Clear communication and great work.'
  });
  await expect(page.getByRole('heading', { name: 'Review Seller' })).toHaveCount(0);
});

test('seller cannot proceed to checkout for their own gig', async ({ page }) => {
  await mockGateway(page, { initialUser: 'seller' });
  await signInAs(page, sellerUser.username);
  await page.goto(`/gig/${encodeURIComponent(seller.username)}/${encodeURIComponent(gig.title)}/${seller._id}/${gig.id}/view`);
  await expect(page.getByRole('heading', { name: gig.title })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continue' })).toBeDisabled();
});

test('inbox route loads the conversation list and empty conversation state', async ({ page }) => {
  await mockGateway(page);
  await signInAs(page);
  await page.goto('/inbox');

  await expect(page.getByRole('heading', { name: 'All Conversations' })).toBeVisible();
  await expect(page.getByText('Select a user to chat with.')).toBeVisible();
});

test('deep-linked inbox conversation renders its message history', async ({ page }) => {
  await mockGateway(page, { messages: [{
    _id: 'message-e2e-1',
    conversationId: 'conversation-e2e-1',
    body: 'Can you build a React landing page?',
    createdAt: '2026-12-03T10:00:00.000Z',
    senderUsername: buyer.username,
    senderPicture: buyer.profilePicture,
    receiverUsername: seller.username,
    receiverPicture: seller.profilePicture,
    gigId: gig.id,
    sellerId: seller._id,
    buyerId: 'buyer-42',
    isRead: true,
    hasOffer: false
  }] });
  await signInAs(page);
  await page.goto(`/inbox/${encodeURIComponent(seller.username)}/conversation-e2e-1`);

  await expect(page.getByText('Can you build a React landing page?')).toBeVisible();
  await expect(page.getByPlaceholder('Enter your message...')).toBeVisible();
});

test('notification bell opens an order notification and follows it to order activity', async ({ page }) => {
  await mockGateway(page, {
    notifications: [{
      _id: 'notification-e2e-1',
      senderUsername: seller.username,
      receiverUsername: buyer.username,
      senderPicture: seller.profilePicture,
      receiverPicture: buyer.profilePicture,
      message: 'sent an order update',
      createdAt: '2026-12-03T10:00:00.000Z',
      isRead: false,
      orderId: activeOrder.orderId
    }]
  });
  await signInAs(page);
  await page.getByRole('button', { name: 'Notifications (unread)' }).click();
  await expect(page.getByText('Avi Rawat sent an order update')).toBeVisible();
  await page.getByText('Avi Rawat sent an order update').click();

  await expect(page).toHaveURL(/\/orders\/JOE2E000001\/activities$/);
  await expect(page.getByText('Your order details')).toBeVisible();
});

test('seller profile tabs load overview, active gigs, and ratings', async ({ page }) => {
  await mockGateway(page, { initialUser: 'seller' });
  await signInAs(page, sellerUser.username);
  await page.goto(`/seller_profile/${encodeURIComponent(seller.username)}/${seller._id}/view`);
  await expect(page.getByText('@avi rawat', { exact: true })).toBeVisible();

  await page.getByText('Active Gigs', { exact: true }).click();
  await expect(page.getByText(gig.basicTitle)).toBeVisible();
  await page.locator('ul li').filter({ hasText: 'Ratings & Reviews' }).click();
  await expect(page.getByText('No reviews yet.', { exact: true })).toBeVisible();
});

test('seller onboarding and gig editor routes render their forms', async ({ page }) => {
  await mockGateway(page, { initialUser: 'seller' });
  await signInAs(page, sellerUser.username);

  await page.goto('/seller_onboarding');
  await expect(page.getByRole('button', { name: 'Create Profile' })).toBeVisible();
  await expect(page.getByText('Fullname', { exact: false })).toBeVisible();

  await page.goto(`/manage_gigs/new/${seller._id}`);
  await expect(page.getByRole('button', { name: 'Create Gig' })).toBeVisible();

  await page.goto('/manage_gigs/edit/gig-99');
  await expect(page.getByRole('button', { name: 'Edit Gig' })).toBeVisible();
});

test('settings page accepts a password change response', async ({ page }) => {
  await mockGateway(page);
  await signInAs(page);
  await page.goto(`/${encodeURIComponent(buyer.username)}/edit`);
  await page.getByLabel('Current Password').fill('old-e2e-password');
  await page.getByLabel('New Password').fill('new-e2e-password');
  await page.getByRole('button', { name: 'Save Changes' }).click();
  await expect(page.getByText('Password updated successfully.')).toBeVisible();
});

test('all protected application routes remain renderable for a signed-in user', async ({ page }) => {
  test.setTimeout(120_000);
  await mockGateway(page, { initialUser: 'seller', sellerOrders: [activeOrder] });
  await signInAs(page, sellerUser.username);
  const protectedRoutes = [
    `/users/${encodeURIComponent(buyer.username)}/buyer-42/orders`,
    '/seller_onboarding',
    `/seller_profile/${encodeURIComponent(seller.username)}/${seller._id}/edit`,
    `/seller_profile/${encodeURIComponent(seller.username)}/${seller._id}/view`,
    `/avi-rawat/${seller._id}/seller_dashboard`,
    `/avi-rawat/${seller._id}/manage_orders`,
    `/avi-rawat/${seller._id}/manage_earnings`,
    `/manage_gigs/new/${seller._id}`,
    `/gig/${encodeURIComponent(seller.username)}/${encodeURIComponent(gig.title)}/${seller._id}/${gig.id}/view`,
    '/manage_gigs/edit/gig-99',
    '/categories/programming-tech',
    '/search/gigs?query=react',
    '/inbox',
    `/inbox/${encodeURIComponent(seller.username)}/conversation-e2e-1`,
    '/orders/JOE2E000001/activities',
    '/gig/checkout/gig-99',
    `/gig/order/requirement/gig-99?offer=${encodeURIComponent(JSON.stringify(activeOrder.offer))}&order_date=2026-12-03&payment_intent=pi_e2e000001`,
    `/${encodeURIComponent(sellerUser.username)}/edit`
  ];

  for (const route of protectedRoutes) {
    await page.goto(route, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('body')).not.toContainText('Page Not Found', { timeout: 5_000 });
    await expect(page.locator('body')).not.toBeEmpty();
  }
});

test('marketplace layout remains usable at a narrow mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockGateway(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Hire expert freelancers/ })).toBeVisible();
  await expect(page.getByPlaceholder('Search')).toBeVisible();
});
