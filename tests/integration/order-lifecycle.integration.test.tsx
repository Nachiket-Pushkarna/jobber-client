import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addAuthUser } from 'src/features/auth/reducers/auth.reducer';
import Order from 'src/features/order/components/Order';
import { jsonResponse, mockApi, renderIntegration } from './testHarness';

const socketMock = vi.hoisted(() => ({ on: vi.fn(), off: vi.fn(), emit: vi.fn(), connected: true }));
vi.mock('src/sockets/socket.service', () => ({ socket: socketMock, socketService: { setupSocketConnection: () => socketMock } }));
vi.mock('@react-pdf/renderer', () => ({
  BlobProvider: ({ children }: { children: (result: { url: string; loading: boolean; error: null }) => React.ReactNode }) =>
    children({ url: 'blob:invoice-test', loading: false, error: null }),
  Document: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Page: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Text: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
  View: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
  StyleSheet: { create: (styles: object) => styles },
  Font: { register: vi.fn() }
}));

const originalScrollIntoView = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollIntoView');
beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
});
afterEach(() => {
  if (originalScrollIntoView) Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', originalScrollIntoView);
  else Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
});

const deliveredOrder = {
  orderId: 'order-complete-1',
  invoiceId: 'invoice-1',
  status: 'in progress',
  buyerId: 'buyer-1',
  buyerUsername: 'Buyer One',
  buyerEmail: 'buyer@example.test',
  buyerImage: 'https://example.test/buyer.jpg',
  sellerId: 'seller-1',
  sellerUsername: 'Seller One',
  sellerEmail: 'seller@example.test',
  sellerImage: 'https://example.test/seller.jpg',
  gigId: 'gig-1',
  gigCoverImage: 'https://example.test/gig.jpg',
  gigMainTitle: 'Website design',
  price: 50,
  quantity: 1,
  serviceFee: 2.75,
  dateOrdered: '2026-12-03T10:00:00.000Z',
  offer: {
    gigTitle: 'Landing Page Starter', description: 'A responsive landing page', price: 50,
    deliveryInDays: 2, oldDeliveryDate: '2026-12-05T10:00:00.000Z',
    newDeliveryDate: '2026-12-05T10:00:00.000Z', accepted: true, cancelled: false
  },
  delivered: true,
  deliveredWork: [{ message: 'The finished responsive site is ready.', file: 'https://example.test/site.zip', fileName: 'site.zip', fileType: 'zip', fileSize: 2048 }],
  events: {
    placeOrder: '2026-12-03T10:00:00.000Z',
    requirements: '2026-12-03T10:00:00.000Z',
    orderStarted: '2026-12-03T10:00:00.000Z',
    orderDelivered: '2026-12-03T11:00:00.000Z'
  }
};

describe('delivered order completion integration', () => {
  it('loads the delivered work and approves it through the order API', async () => {
    const requests = mockApi(async (request) => {
      const path = new URL(request.url).pathname;
      if (request.method === 'GET' && path.endsWith('/order/order-complete-1')) return jsonResponse({ order: deliveredOrder });
      if (request.method === 'GET' && path.endsWith('/review/order/order-complete-1')) return jsonResponse({ reviews: [] });
      if (request.method === 'PUT' && path.endsWith('/order/approve-order/order-complete-1')) return jsonResponse({ message: 'Order approved' });
      return jsonResponse({ message: `Unexpected request: ${request.method} ${path}` }, 404);
    });
    const { store } = renderIntegration(
      <Routes><Route path="/orders/:orderId/activities" element={<Order />} /></Routes>,
      { route: '/orders/order-complete-1/activities' }
    );
    store.dispatch(addAuthUser({ authInfo: {
      id: 10, username: 'Buyer One', email: 'buyer@example.test', emailVerified: 1,
      profilePicture: 'https://example.test/buyer.jpg', country: 'India'
    } }));
    const user = userEvent.setup();

    expect(await screen.findByText('Your delivery is here!')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Yes, Approve delivery' }));
    await user.click(screen.getByRole('button', { name: 'Approve Final Delivery' }));

    await waitFor(() => expect(requests.some((request) =>
      request.method === 'PUT' && new URL(request.url).pathname.endsWith('/order/approve-order/order-complete-1')
    )).toBe(true));
    const approval = requests.find((request) => request.method === 'PUT');
    expect(await approval?.clone().json()).toMatchObject({
      sellerId: 'seller-1', buyerId: 'buyer-1', ongoingJobs: -1, completedJobs: 1, totalEarnings: 40, purchasedGigs: 'gig-1'
    });
  });
});
