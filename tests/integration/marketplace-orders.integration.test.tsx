import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Gigs from 'src/features/gigs/components/gigs/Gigs';
import ManageOrders from 'src/features/seller/components/dashboard/ManageOrders';
import ManageEarnings from 'src/features/seller/components/dashboard/ManageEarnings';
import Seller from 'src/features/seller/components/dashboard/Seller';
import SellerDashboard from 'src/features/seller/components/dashboard/SellerDashboard';
import { mockApi, jsonResponse, renderIntegration } from './testHarness';

const socketMock = vi.hoisted(() => ({
  connected: true,
  on: vi.fn(),
  off: vi.fn(),
  emit: vi.fn()
}));

vi.mock('src/sockets/socket.service', () => ({
  socket: socketMock,
  socketService: { setupSocketConnection: () => socketMock }
}));
vi.mock('react-sticky-box', () => ({ default: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));

describe('marketplace and seller dashboard integration', () => {
  beforeEach(() => {
    socketMock.on.mockClear();
    socketMock.off.mockClear();
    socketMock.emit.mockClear();
  });

  it('loads search results from the API and navigates to a selected gig', async () => {
    const requests = mockApi(async (request) => {
      const url = new URL(request.url);
      expect(url.pathname).toBe('/api/gateway/v1/gig/search/0/10/forward');
      return jsonResponse({ total: 1, gigs: [gigFixture] });
    });
    const user = userEvent.setup();
    renderIntegration(
      <>
        <Routes>
          <Route path="/search/gigs" element={<Gigs type="search" />} />
          <Route path="/gig/:username/:title/:sellerId/:gigId/view" element={<h1>Gig details route</h1>} />
        </Routes>
        <LocationSnapshot />
      </>,
      { route: '/search/gigs?query=react-landing-page' }
    );

    expect(await screen.findByText('One responsive React landing page')).toBeVisible();
    expect(screen.getByText('1 services available')).toBeVisible();
    expect(requests).toHaveLength(1);
    expect(new URL(requests[0].url).searchParams.get('query')).toBe('react landing page');

    await user.click(screen.getByText('One responsive React landing page'));
    expect(screen.getByTestId('current-path')).toHaveTextContent('/gig/avi rawat/react-landing-page/seller-42/gig-99/view');
    expect(screen.getByRole('heading', { name: 'Gig details route' })).toBeVisible();
  });

  it('loads the seller order list and filters active, completed, and cancelled tabs', async () => {
    const requests = mockApi(async (request) => {
      const path = new URL(request.url).pathname;
      if (path.endsWith('/seller/id/seller-42')) return jsonResponse({ seller: sellerFixture });
      if (path.endsWith('/gig/seller/seller-42')) return jsonResponse({ gigs: [] });
      if (path.endsWith('/gig/seller/pause/seller-42')) return jsonResponse({ gigs: [] });
      if (path.endsWith('/order/seller/seller-42')) {
        return jsonResponse({
          orders: [
            orderFixture('active-1', 'in progress', 'Active React project'),
            orderFixture('done-1', 'completed', 'Completed logo project'),
            orderFixture('cancel-1', 'cancelled', 'Cancelled writing project')
          ]
        });
      }
      return jsonResponse({ message: `Unexpected request: ${path}` }, 404);
    });
    const user = userEvent.setup();
    renderIntegration(
      <Routes>
        <Route path="/:username/:sellerId" element={<Seller />}>
          <Route path="manage_orders" element={<ManageOrders />} />
        </Route>
      </Routes>,
      { route: '/avi-rawat/seller-42/manage_orders' }
    );

    expect(await screen.findByRole('link', { name: 'Active React project' })).toBeVisible();
    expect(requests).toHaveLength(4);
    await user.click(screen.getByRole('link', { name: /Completed/ }));
    expect(await screen.findByRole('link', { name: 'Completed logo project' })).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Active React project' })).toBeNull();

    await user.click(screen.getByRole('link', { name: /Cancelled/ }));
    expect(await screen.findByRole('link', { name: 'Cancelled writing project' })).toBeVisible();
    await waitFor(() => expect(socketMock.on).toHaveBeenCalledWith('order notification', expect.any(Function)));
  });

  it('shows the seller active order from the dashboard Active Orders tab', async () => {
    mockApi(async (request) => {
      const path = new URL(request.url).pathname;
      if (path.endsWith('/seller/id/seller-42')) return jsonResponse({ seller: sellerFixture });
      if (path.endsWith('/gig/seller/seller-42')) return jsonResponse({ gigs: [gigFixture] });
      if (path.endsWith('/gig/seller/pause/seller-42')) return jsonResponse({ gigs: [] });
      if (path.endsWith('/order/seller/seller-42')) return jsonResponse({ orders: [orderFixture('active-1', 'in progress', 'Active React project')] });
      return jsonResponse({ message: `Unexpected request: ${path}` }, 404);
    });
    const user = userEvent.setup();
    renderIntegration(
      <Routes>
        <Route path="/:username/:sellerId" element={<Seller />}>
          <Route path="seller_dashboard" element={<SellerDashboard />} />
        </Route>
      </Routes>,
      { route: '/avi-rawat/seller-42/seller_dashboard' }
    );

    await user.click(await screen.findByText('ACTIVE ORDERS'));
    expect(await screen.findByRole('link', { name: 'View' })).toBeVisible();
    expect(screen.getByText('Nachiket22')).toBeVisible();
    expect(screen.getByText('Avi Rawat')).toBeVisible();
  });

  it('shows completed seller earnings and opens the associated order activity', async () => {
    mockApi(async (request) => {
      const path = new URL(request.url).pathname;
      if (path.endsWith('/seller/id/seller-42')) return jsonResponse({ seller: { ...sellerFixture, totalEarnings: 120, completedJobs: 3 } });
      if (path.endsWith('/gig/seller/seller-42')) return jsonResponse({ gigs: [] });
      if (path.endsWith('/gig/seller/pause/seller-42')) return jsonResponse({ gigs: [] });
      if (path.endsWith('/order/seller/seller-42')) {
        return jsonResponse({
          orders: [
            { ...orderFixture('done-1', 'delivered', 'Completed React project'), events: { orderDelivered: '2026-12-03T10:00:00.000Z' } },
            orderFixture('active-1', 'in progress', 'Active React project')
          ]
        });
      }
      return jsonResponse({ message: `Unexpected request: ${path}` }, 404);
    });
    const user = userEvent.setup();
    renderIntegration(
      <Routes>
        <Route path="/:username/:sellerId" element={<Seller />}>
          <Route path="manage_earnings" element={<ManageEarnings />} />
        </Route>
        <Route path="/orders/:orderId/activities" element={<h1>Order activity opened</h1>} />
      </Routes>,
      { route: '/avi-rawat/seller-42/manage_earnings' }
    );

    expect(await screen.findByText('$120')).toBeVisible();
    expect(screen.getByText('$50')).toBeVisible();
    expect(screen.getByText('3')).toBeVisible();
    expect(screen.getByText('Earning')).toBeVisible();
    expect(screen.getByText('US $40')).toBeVisible();
    expect(screen.queryByText('Active React project')).toBeNull();

    await user.click(screen.getByRole('link', { name: 'done-1' }));
    expect(await screen.findByRole('heading', { name: 'Order activity opened' })).toBeVisible();
  });
});

function LocationSnapshot() {
  const { pathname } = useLocation();
  return <output data-testid="current-path">{pathname}</output>;
}

const gigFixture = {
  _id: 'gig-99',
  id: 'gig-99',
  sellerId: 'seller-42',
  username: 'Avi Rawat',
  title: 'React Landing Page',
  basicTitle: 'Landing Page Starter',
  basicDescription: 'One responsive React landing page',
  description: 'Build a clean landing page.',
  coverImage: 'https://example.test/gig.jpg',
  profilePicture: 'https://example.test/avi.jpg',
  categories: 'Programming & Tech',
  price: 50,
  ratingsCount: 0,
  ratingSum: 0,
  deliveryInDays: 2,
  active: true
};

const sellerFixture = {
  _id: 'seller-42',
  username: 'Avi Rawat',
  email: 'avi@example.test',
  profilePicture: 'https://example.test/avi.jpg',
  fullName: 'Avi Rawat',
  country: 'India',
  description: 'Frontend developer',
  oneliner: 'React developer',
  skills: [],
  ratingsCount: 0,
  ratingSum: 0
};

function orderFixture(orderId: string, status: string, gigTitle: string) {
  return {
    orderId,
    status,
    buyerUsername: 'Nachiket22',
    buyerImage: 'https://example.test/buyer.jpg',
    sellerId: 'seller-42',
    gigId: 'gig-99',
    gigCoverImage: gigFixture.coverImage,
    gigBasicTitle: gigFixture.basicTitle,
    offer: { gigTitle, newDeliveryDate: '2026-12-05T10:00:00.000Z' },
    dateOrdered: '2026-12-03T10:00:00.000Z',
    approvedAt: '2026-12-03T10:00:00.000Z',
    price: 50,
    events: {}
  };
}
