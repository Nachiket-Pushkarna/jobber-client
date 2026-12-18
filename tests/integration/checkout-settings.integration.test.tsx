import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Checkout from 'src/features/order/components/Checkout';
import ChangePassword from 'src/features/settings/components/ChangePassword';
import { addAuthUser } from 'src/features/auth/reducers/auth.reducer';
import { mockApi, jsonResponse, renderIntegration } from './testHarness';

vi.mock('@stripe/stripe-js', () => ({ loadStripe: vi.fn(() => Promise.resolve(null)) }));
vi.mock('@stripe/react-stripe-js', () => ({
  Elements: ({ children }: { children: React.ReactNode }) => <div data-testid="stripe-elements">{children}</div>
}));
vi.mock('src/features/order/components/checkout-form/CheckoutForm', () => ({
  default: ({ gigId, offer }: { gigId: string; offer: { price: number } }) => (
    <div role="form" aria-label="Payment form">Card form for gig {gigId} at ${offer.price}</div>
  )
}));

const buyer = {
  id: 42,
  username: 'Nachiket22',
  email: 'nachiket@example.test',
  emailVerified: 1,
  profilePicture: 'https://example.test/buyer.jpg',
  country: 'India'
};

const gig = {
  _id: 'gig-99',
  id: 'gig-99',
  sellerId: 'seller-42',
  username: 'Avi Rawat',
  email: 'avi@example.test',
  title: 'React Landing Page',
  description: 'A responsive landing page',
  coverImage: 'https://example.test/gig.jpg',
  profilePicture: 'https://example.test/avi.jpg',
  categories: 'Programming & Tech',
  price: 50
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

afterEach(() => {
  window.localStorage.clear();
});

describe('checkout and account settings integration', () => {
  it('creates a payment intent for another seller’s gig and renders the payment form with the returned client secret', async () => {
    const requests = mockApi(async (request) => {
      const url = new URL(request.url);
      if (request.method === 'GET' && url.pathname.endsWith('/gig/gig-99')) return jsonResponse({ gig });
      if (request.method === 'POST' && url.pathname.endsWith('/order/create-payment-intent')) {
        return jsonResponse({ clientSecret: 'pi_test_secret', paymentIntentId: 'pi_test123' });
      }
      return jsonResponse({ message: `Unexpected request: ${request.method} ${url.pathname}` }, 404);
    });
    const { store } = renderIntegration(
      <Routes>
        <Route path="/gig/checkout/:gigId" element={<Checkout />} />
      </Routes>,
      { route: `/gig/checkout/gig-99?offer=${encodeURIComponent(JSON.stringify(offer))}` }
    );
    store.dispatch(addAuthUser({ authInfo: buyer }));

    expect(await screen.findByRole('form', { name: 'Payment form' })).toHaveTextContent('Card form for gig gig-99 at $50');
    expect(screen.getByText('$2.75')).toBeVisible();
    expect(screen.getByText('$52.75')).toBeVisible();
    await waitFor(() => expect(requests.some((request) => request.method === 'POST')).toBe(true));
    const intentRequest = requests.find((request) => request.method === 'POST');
    expect(intentRequest).toBeDefined();
    expect(await intentRequest!.clone().json()).toEqual({ gigId: 'gig-99', price: 50 });
    expect(JSON.parse(window.localStorage.getItem('paymentIntentId') ?? 'null')).toBe('pi_test123');
  });

  it('does not create a payment intent when the signed-in user owns the gig', async () => {
    const requests = mockApi(async (request) => {
      const url = new URL(request.url);
      if (url.pathname.endsWith('/gig/gig-99')) return jsonResponse({ gig: { ...gig, username: buyer.username, email: buyer.email } });
      return jsonResponse({ message: 'Unexpected request' }, 404);
    });
    const { store } = renderIntegration(
      <Routes>
        <Route path="/gig/checkout/:gigId" element={<Checkout />} />
      </Routes>,
      { route: `/gig/checkout/gig-99?offer=${encodeURIComponent(JSON.stringify(offer))}` }
    );
    store.dispatch(addAuthUser({ authInfo: buyer }));

    expect(await screen.findByText('You cannot buy your own gig.')).toBeVisible();
    expect(requests.some((request) => request.method === 'POST')).toBe(false);
    expect(screen.queryByTestId('stripe-elements')).toBeNull();
  });

  it('submits password changes through the API and shows the success state', async () => {
    const requests = mockApi(async (request) => {
      expect(new URL(request.url).pathname).toBe('/api/gateway/v1/auth/change-password');
      return jsonResponse({ message: 'Password updated successfully.' });
    });
    const user = userEvent.setup();
    renderIntegration(
      <Routes>
        <Route path="/settings" element={<ChangePassword />} />
      </Routes>,
      { route: '/settings' }
    );

    await user.type(screen.getByLabelText('Current Password'), 'old-password');
    await user.type(screen.getByLabelText('New Password'), 'new-password');
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Password updated successfully.');
    expect(requests).toHaveLength(1);
    expect(await requests[0].clone().json()).toEqual({ currentPassword: 'old-password', newPassword: 'new-password' });
  });
});
