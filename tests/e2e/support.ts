import { expect, type Page } from '@playwright/test';

export const buyer = {
  id: 42,
  username: 'E2E Buyer',
  email: 'buyer@example.test',
  emailVerified: 1,
  profilePicture: 'https://example.test/buyer.jpg',
  country: 'India'
};

export const sellerUser = {
  id: 43,
  username: 'Avi Rawat',
  email: 'seller@example.test',
  emailVerified: 1,
  profilePicture: 'https://example.test/avi.jpg',
  country: 'India'
};

export const seller = {
  _id: 'seller-42',
  id: 'seller-42',
  username: sellerUser.username,
  email: sellerUser.email,
  profilePicture: sellerUser.profilePicture,
  fullName: 'Avi Rawat',
  oneliner: 'Frontend developer building polished React experiences',
  description: 'I build accessible web experiences.',
  country: 'India',
  responseTime: 24,
  createdAt: '2024-01-01T00:00:00.000Z',
  recentDelivery: '2026-12-01T00:00:00.000Z',
  totalGigs: 1,
  completedJobs: 1,
  ongoingJobs: 1,
  totalEarnings: 50,
  ratingsCount: 1,
  ratingSum: 5,
  skills: ['React', 'TypeScript'],
  languages: [{ language: 'English', level: 'Fluent' }],
  experience: [],
  education: [],
  socialLinks: [],
  certificates: []
};

export const gig = {
  _id: 'gig-99',
  id: 'gig-99',
  sellerId: seller._id,
  username: seller.username,
  email: seller.email,
  title: 'I will build a React landing page',
  basicTitle: 'React Landing Page',
  basicDescription: 'A clean responsive React landing page.',
  description: 'A responsive landing page built with React and TypeScript.',
  coverImage: 'https://example.test/gig.jpg',
  profilePicture: seller.profilePicture,
  categories: 'Programming & Tech',
  subCategories: ['Website Development'],
  tags: ['React', 'landing page'],
  price: 50,
  expectedDelivery: '2 Days',
  deliveryInDays: 2,
  active: true,
  ratingSum: 5,
  ratingsCount: 1,
  ratingCategories: []
};

export const activeOrder = {
  offer: {
    gigTitle: 'React Landing Page',
    price: 50,
    description: 'A clean responsive React landing page.',
    deliveryInDays: 2,
    oldDeliveryDate: '2026-12-05T00:00:00.000Z',
    newDeliveryDate: '2026-12-05T00:00:00.000Z',
    accepted: true,
    cancelled: false
  },
  gigId: gig.id,
  sellerId: seller._id,
  sellerImage: seller.profilePicture,
  sellerUsername: seller.username,
  sellerEmail: seller.email,
  gigCoverImage: gig.coverImage,
  gigMainTitle: gig.title,
  gigBasicTitle: gig.basicTitle,
  gigBasicDescription: gig.basicDescription,
  buyerId: 'buyer-42',
  buyerUsername: buyer.username,
  buyerImage: buyer.profilePicture,
  buyerEmail: buyer.email,
  status: 'in progress',
  orderId: 'JOE2E000001',
  invoiceId: 'JIE2E000001',
  quantity: 1,
  dateOrdered: '2026-12-03T10:00:00.000Z',
  price: 50,
  serviceFee: 2.75,
  requirements: 'Please use the supplied brand colors.',
  paymentIntent: 'pi_e2e000001',
  events: {
    placeOrder: '2026-12-03T10:00:00.000Z',
    requirements: '2026-12-03T10:01:00.000Z',
    orderStarted: '2026-12-03T10:01:00.000Z'
  }
};

export const completedOrder = {
  ...activeOrder,
  orderId: 'JOE2E000002',
  status: 'completed',
  approved: true,
  approvedAt: '2026-12-02T10:00:00.000Z'
};

export const cancelledOrder = {
  ...activeOrder,
  orderId: 'JOE2E000003',
  status: 'cancelled',
  approvedAt: '2026-12-02T10:00:00.000Z'
};

type MockOptions = {
  initialUser?: 'buyer' | 'seller';
  buyerOrders?: unknown[];
  sellerOrders?: unknown[];
  order?: unknown;
  conversations?: unknown[];
  messages?: unknown[];
  notifications?: unknown[];
  failSignIn?: boolean;
  disableStripe?: boolean;
};

const json = (body: unknown, status = 200) => ({
  status,
  contentType: 'application/json',
  body: JSON.stringify(body)
});

export async function mockGateway(page: Page, options: MockOptions = {}): Promise<void> {
  let signedInUser = options.initialUser === 'seller' ? sellerUser : options.initialUser === 'buyer' ? buyer : null;
  const currentOrder = options.order ?? activeOrder;
  let createdOrder: Record<string, unknown> | null = null;

  await page.route('**/api/gateway/v1/**', async (route) => {
    const request = route.request();
    const pathname = decodeURIComponent(new URL(request.url()).pathname.replace('/api/gateway/v1/', ''));
    const method = request.method();

    if (pathname === 'auth/currentuser') {
      await route.fulfill(signedInUser ? json({ user: signedInUser }) : json({ message: 'Unauthorized' }, 401));
      return;
    }
    if (pathname === 'auth/signin' && method === 'POST') {
      if (options.failSignIn) {
        await route.fulfill(json({ message: 'Invalid credentials' }, 401));
        return;
      }
      const submitted = request.postDataJSON() as { username?: string };
      signedInUser = submitted.username?.toLowerCase().includes('avi') ? sellerUser : buyer;
      await route.fulfill(json({ message: 'Signed in', user: signedInUser }));
      return;
    }
    if (pathname === 'auth/signup' && method === 'POST') {
      await route.fulfill(json({ message: 'Account created. Verify your email to continue.' }));
      return;
    }
    if (pathname === 'auth/verify-email') {
      await route.fulfill(json({ message: 'Email verified successfully.' }));
      return;
    }
    if (pathname === 'auth/forgot-password') {
      await route.fulfill(json({ message: 'If the account exists, a password reset email will be sent.' }));
      return;
    }
    if (pathname.startsWith('auth/reset-password/')) {
      await route.fulfill(json({ message: 'Password reset successfully.' }));
      return;
    }
    if (pathname === 'auth/change-password') {
      await route.fulfill(json({ message: 'Password updated successfully.' }));
      return;
    }
    if (pathname === 'buyer/username') {
      const user = signedInUser ?? buyer;
      await route.fulfill(json({ buyer: { ...buyer, _id: 'buyer-42', username: user.username, email: user.email, profilePicture: user.profilePicture } }));
      return;
    }
    if (pathname.startsWith('seller/username/')) {
      await route.fulfill(json({ seller: signedInUser?.id === sellerUser.id ? seller : null }));
      return;
    }
    if (pathname === `seller/id/${seller._id}` || pathname.startsWith('seller/id/')) {
      await route.fulfill(json({ seller }));
      return;
    }
    if (pathname === 'seller/random/10') {
      await route.fulfill(json({ sellers: [seller] }));
      return;
    }
    if (pathname === `gig/${gig.id}`) {
      await route.fulfill(json({ gig }));
      return;
    }
    if (pathname.startsWith('gig/search/')) {
      await route.fulfill(json({ gigs: [gig], total: 1 }));
      return;
    }
    if (pathname.startsWith('gig/seller/pause/')) {
      await route.fulfill(json({ gigs: [] }));
      return;
    }
    if (pathname.startsWith('gig/seller/')) {
      await route.fulfill(json({ gigs: [gig] }));
      return;
    }
    if (pathname.startsWith('gig/category/')) {
      await route.fulfill(json({ gigs: [gig], total: 1 }));
      return;
    }
    if (pathname.startsWith('gig/top/') || pathname.startsWith('gig/similar/')) {
      await route.fulfill(json({ gigs: [] }));
      return;
    }
    if (pathname.startsWith('order/notification/')) {
      await route.fulfill(json({ notifications: options.notifications ?? [] }));
      return;
    }
    if (pathname === 'order/buyer/buyer-42' || pathname.startsWith('order/buyer/')) {
      await route.fulfill(json({ orders: options.buyerOrders ?? [] }));
      return;
    }
    if (pathname === `order/seller/${seller._id}` || pathname.startsWith('order/seller/')) {
      await route.fulfill(json({ orders: options.sellerOrders ?? [] }));
      return;
    }
    if (pathname.startsWith('order/') && method === 'GET') {
      const requestedOrderId = pathname.split('/')[1];
      const createdOrderId = createdOrder?.orderId;
      const order = createdOrderId === requestedOrderId ? createdOrder : currentOrder;
      await route.fulfill(json({ order }));
      return;
    }
    if (pathname === 'review' && method === 'POST') {
      const review = request.postDataJSON();
      await route.fulfill(json({ message: 'Review created successfully.', review }));
      return;
    }
    if (pathname.startsWith('review/')) {
      await route.fulfill(json({ reviews: [] }));
      return;
    }
    if (pathname.startsWith('message/conversations/')) {
      await route.fulfill(json({ conversations: options.conversations ?? [] }));
      return;
    }
    if (pathname.startsWith('message/')) {
      await route.fulfill(json({ messages: options.messages ?? [] }));
      return;
    }
    if (pathname === 'order/create-payment-intent' && method === 'POST') {
      await route.fulfill(json({
        clientSecret: options.disableStripe ? '' : 'pi_e2e_secret_test',
        paymentIntentId: 'pi_e2e000001'
      }));
      return;
    }
    if (pathname === 'order' && method === 'POST') {
      createdOrder = request.postDataJSON() as Record<string, unknown>;
      const submittedOrder = createdOrder;
      await route.fulfill(json({ message: 'Order created', order: submittedOrder }));
      return;
    }
    if (pathname === 'message' && method === 'POST') {
      const submittedMessage = request.postDataJSON() as Record<string, unknown>;
      await route.fulfill(json({
        messageData: {
          ...submittedMessage,
          _id: 'message-e2e-sent',
          createdAt: '2026-12-03T10:02:00.000Z'
        }
      }));
      return;
    }

    await route.fulfill(json({}));
  });
}

export async function signInAs(page: Page, username = buyer.username): Promise<void> {
  await page.goto('/');
  await page.getByText('Sign In', { exact: true }).click();
  await page.getByLabel('Email or username').fill(username);
  await page.getByLabel('Password').fill('e2e-test-password');
  await page.getByRole('button', { name: 'LOGIN' }).click();
  await expect(page.getByRole('link', { name: 'Orders' })).toBeVisible();
}
