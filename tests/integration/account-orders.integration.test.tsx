import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import LoginModal from 'src/features/auth/components/Login';
import { addAuthUser } from 'src/features/auth/reducers/auth.reducer';
import BuyerDashboard from 'src/features/buyer/components/BuyerDashboard';
import ProtectedRoute from 'src/features/ProtectedRoute';
import { useAppSelector } from 'src/store/store';
import { mockApi, jsonResponse, renderIntegration } from './testHarness';

const buyer = {
  id: 42,
  username: 'Avi Buyer',
  email: 'avi@example.test',
  emailVerified: 1,
  profilePicture: 'https://example.test/avi.jpg',
  country: 'India'
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('frontend account and order integration', () => {
  it('submits login through RTK Query, stores the returned session, and updates Redux auth state', async () => {
    const requests = mockApi(async (request) => {
      expect(new URL(request.url).pathname).toBe('/api/gateway/v1/auth/signin');
      return jsonResponse({ message: 'Signed in', user: buyer });
    });
    const user = userEvent.setup();
    const { store } = renderIntegration(
      <>
        <LoginModal />
        <AuthSnapshot />
      </>
    );

    await user.type(screen.getByLabelText('Email or username'), buyer.username);
    await user.type(screen.getByLabelText('Password'), 'valid-password');
    await user.click(screen.getByRole('button', { name: 'LOGIN' }));

    await waitFor(() => expect(store.getState().authUser.username).toBe(buyer.username));
    expect(screen.getByTestId('auth-username')).toHaveTextContent(buyer.username);
    expect(sessionStorage.getItem('loggedInuser')).toBe(JSON.stringify(buyer.username));
    expect(requests).toHaveLength(1);
    expect(requests[0].method).toBe('POST');
    expect(await requests[0].clone().json()).toEqual({ username: buyer.username, password: 'valid-password' });
  });

  it('shows API login errors in the form and leaves the user signed out', async () => {
    mockApi(async () => jsonResponse({ message: 'Invalid credentials' }, 400));
    const user = userEvent.setup();
    const { store } = renderIntegration(<LoginModal />);

    await user.type(screen.getByLabelText('Email or username'), buyer.username);
    await user.type(screen.getByLabelText('Password'), 'wrong-password');
    await user.click(screen.getByRole('button', { name: 'LOGIN' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/invalid credentials/i);
    expect(store.getState().authUser.id).toBeNull();
  });

  it('checks the authenticated session before rendering protected content', async () => {
    mockApi(async (request) => {
      const path = new URL(request.url).pathname;
      if (path.endsWith('/auth/currentuser')) return jsonResponse({ user: buyer });
      if (path.endsWith('/buyer/username')) return jsonResponse({ buyer: { _id: 'buyer-42', username: buyer.username } });
      return jsonResponse({ message: `Unexpected request: ${path}` }, 404);
    });
    const { store } = renderIntegration(
      <ProtectedRoute showHomeHeader={false}>
        <h1>Protected order area</h1>
      </ProtectedRoute>
    );
    store.dispatch(addAuthUser({ authInfo: buyer }));

    expect(await screen.findByRole('heading', { name: 'Protected order area' })).toBeVisible();
    await waitFor(() => expect(store.getState().buyer.username).toBe(buyer.username));
  });

  it('loads buyer orders from the API and switches between active and completed orders', async () => {
    const requests = mockApi(async (request) => {
      expect(new URL(request.url).pathname).toBe('/api/gateway/v1/order/buyer/buyer-42');
      return jsonResponse({
        orders: [
          makeOrder('active-1', 'in progress', 'Landing page in progress'),
          makeOrder('done-1', 'completed', 'Completed brand design'),
          makeOrder('cancel-1', 'cancelled', 'Cancelled video edit')
        ]
      });
    });
    const user = userEvent.setup();
    renderIntegration(
      <Routes>
        <Route path="/users/:username/:buyerId/orders" element={<BuyerDashboard />} />
      </Routes>,
      { route: '/users/Avi%20Buyer/buyer-42/orders' }
    );

    const activeLink = await screen.findByRole('link', { name: /Landing page in progress/ });
    expect(activeLink).toBeVisible();
    expect(requests).toHaveLength(1);

    await user.click(screen.getByRole('link', { name: /Completed/ }));
    expect(await screen.findByRole('link', { name: /Completed brand design/ })).toBeVisible();
    expect(screen.queryByRole('link', { name: /Landing page in progress/ })).toBeNull();

    await user.click(screen.getByRole('link', { name: /Cancelled/ }));
    const cancelledHeading = screen.getByText('cancelled orders');
    expect(cancelledHeading).toBeVisible();
    expect(screen.getByRole('link', { name: /Cancelled video edit/ })).toBeVisible();
  });
});

function AuthSnapshot() {
  const username = useAppSelector((state) => state.authUser.username);
  return <output data-testid="auth-username">{username ?? 'signed out'}</output>;
}

function makeOrder(orderId: string, status: string, title: string) {
  return {
    orderId,
    status,
    gigBasicTitle: title,
    gigCoverImage: 'https://example.test/gig.jpg',
    dateOrdered: '2026-12-03T10:00:00.000Z',
    approvedAt: '2026-12-03T10:00:00.000Z',
    offer: { newDeliveryDate: '2026-12-05T10:00:00.000Z' },
    price: 50
  };
}
