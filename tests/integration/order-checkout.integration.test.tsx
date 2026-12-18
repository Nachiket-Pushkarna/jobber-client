import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Requirement from 'src/features/order/components/Requirement';
import { addAuthUser } from 'src/features/auth/reducers/auth.reducer';
import { mockApi, jsonResponse, renderIntegration } from './testHarness';

vi.mock('@react-pdf/renderer', () => ({
  BlobProvider: ({ children }: { children: (value: { url: string; loading: boolean; error: null }) => React.ReactNode }) =>
    children({ url: 'blob:invoice-test', loading: false, error: null }),
  Document: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Page: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Text: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
  View: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
  StyleSheet: { create: (styles: object) => styles },
  Font: { register: vi.fn() }
}));

const signedInBuyer = {
  id: 42,
  username: 'Nachiket22',
  email: 'nachiket@example.test',
  emailVerified: 1,
  profilePicture: 'https://example.test/buyer.jpg',
  country: 'India'
};

const sellerGig = {
  _id: 'gig-99',
  id: 'gig-99',
  sellerId: 'seller-42',
  username: 'Avi Rawat',
  email: 'avi@example.test',
  title: 'React Landing Page',
  basicTitle: 'Landing Page Starter',
  basicDescription: 'One responsive React landing page',
  description: 'Build a responsive landing page for my business.',
  coverImage: 'https://example.test/gig.jpg',
  profilePicture: 'https://example.test/avi.jpg',
  categories: 'Programming & Tech',
  price: 50,
  ratingsCount: 0,
  ratingSum: 0,
  deliveryInDays: 2,
  active: true
};

const offer = {
  gigTitle: 'Landing Page Starter',
  description: 'A custom React landing page',
  price: 50,
  deliveryInDays: 2,
  oldDeliveryDate: '2026-12-05T10:00:00.000Z',
  newDeliveryDate: '2026-12-05T10:00:00.000Z',
  accepted: true,
  cancelled: false
};

afterEach(() => window.localStorage.clear());

describe('buyer order creation integration', () => {
  it('loads the gig and buyer, submits requirements, and navigates after the order API succeeds', async () => {
    window.localStorage.setItem('paymentIntentId', JSON.stringify('pi_test123abc'));
    const requests = mockApi(async (request) => {
      const url = new URL(request.url);
      if (request.method === 'GET' && url.pathname.endsWith('/gig/gig-99')) {
        return jsonResponse({ gig: sellerGig });
      }
      if (request.method === 'GET' && url.pathname.endsWith('/buyer/username')) {
        return jsonResponse({ buyer: { _id: 'buyer-42', ...signedInBuyer } });
      }
      if (request.method === 'POST' && url.pathname.endsWith('/order')) {
        const body = await request.clone().json();
        return jsonResponse({ order: { ...body, orderId: body.orderId } });
      }
      return jsonResponse({ message: `Unexpected request: ${request.method} ${url.pathname}` }, 404);
    });
    const storeAndUser = renderIntegration(
      <>
        <Routes>
          <Route path="/gig/order/requirement/:gigId" element={<Requirement />} />
          <Route path="/orders/:orderId/activities" element={<OrderDestination />} />
        </Routes>
        <CurrentLocation />
      </>,
      {
        route: `/gig/order/requirement/gig-99?offer=${encodeURIComponent(JSON.stringify(offer))}&order_date=2026-12-03T10%3A00%3A00.000Z`
      }
    );
    storeAndUser.store.dispatch(addAuthUser({ authInfo: signedInBuyer }));
    const user = userEvent.setup();

    await screen.findByText('Landing Page Starter');
    const startOrder = screen.getByRole('button', { name: 'Start Order' });
    await waitFor(() => expect(startOrder).toBeEnabled());
    await user.type(screen.getByPlaceholderText('Write a brief description...'), 'Please include mobile styling.');
    await user.click(startOrder);

    expect(await screen.findByRole('heading', { name: 'Order activity page' })).toBeVisible();
    await waitFor(() => expect(requests.some((request) => new URL(request.url).pathname.endsWith('/order'))).toBe(true));
    const createRequest = requests.find((request) => request.method === 'POST');
    expect(createRequest).toBeDefined();
    const body = await createRequest!.clone().json();
    expect(body).toMatchObject({
      buyerId: 'buyer-42',
      buyerUsername: 'Nachiket22',
      sellerId: 'seller-42',
      sellerUsername: 'Avi Rawat',
      paymentIntent: 'pi_test123abc',
      requirements: 'Please include mobile styling.',
      status: 'in progress'
    });
    expect(window.localStorage.getItem('paymentIntentId')).toBeNull();
    expect(screen.getByTestId('current-location')).toHaveTextContent('/orders/JO');
  });
});

function OrderDestination() {
  return <h1>Order activity page</h1>;
}

function CurrentLocation() {
  const location = useLocation();
  return <output data-testid="current-location">{location.pathname}</output>;
}
