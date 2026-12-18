import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import ConfirmEmail from 'src/features/auth/components/ConfirmEmail';
import ForgotPassword from 'src/features/auth/components/ForgotPassword';
import Register from 'src/features/auth/components/Register';
import ResetPassword from 'src/features/auth/components/ResetPassword';
import { jsonResponse, mockApi, renderIntegration } from './testHarness';

describe('account recovery and verification integration', () => {
  beforeEach(() => {
    // Each case installs its own API handler; this block intentionally has no network state.
  });

  it('registers a buyer with the chosen country and uploaded profile image, then establishes the session', async () => {
    const requests = mockApi(async (request) => {
      expect(new URL(request.url).pathname).toBe('/api/gateway/v1/auth/signup');
      expect(request.method).toBe('POST');
      expect(await request.json()).toEqual({
        username: 'New Buyer',
        email: 'new-buyer@example.test',
        password: 'secret-pass',
        country: 'India',
        profilePicture: 'data:image/png;base64,YXZhdGFy'
      });
      return jsonResponse({ user: {
        id: 84, username: 'New Buyer', email: 'new-buyer@example.test', emailVerified: 0,
        country: 'India', profilePicture: 'data:image/png;base64,YXZhdGFy'
      } });
    });
    const user = userEvent.setup();
    const { store } = renderIntegration(<Register />);

    await user.type(screen.getByLabelText('Username'), 'New Buyer');
    await user.type(screen.getByLabelText('Email'), 'new-buyer@example.test');
    await user.type(screen.getByLabelText('Password'), 'secret-pass');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(screen.getByRole('button', { name: 'Select Country' }));
    const countrySearch = screen.getByPlaceholderText('Search...');
    await user.clear(countrySearch);
    await user.type(countrySearch, 'India');
    await user.click(await screen.findByText('India', { exact: true }));
    const photo = new File(['avatar'], 'avatar.png', { type: 'image/png' });
    await user.upload(document.querySelector<HTMLInputElement>('input[type="file"]')!, photo);
    await user.click(await screen.findByRole('button', { name: 'SIGNUP' }));

    await waitFor(() => expect(store.getState().authUser).toMatchObject({ id: 84, username: 'New Buyer', emailVerified: 0, country: 'India' }));
    expect(window.sessionStorage.getItem('isLoggedIn')).toBe('true');
    expect(window.sessionStorage.getItem('loggedInuser')).toBe(JSON.stringify('New Buyer'));
    expect(requests).toHaveLength(1);
  });

  it('requests a password reset through the API and shows the server response', async () => {
    const requests = mockApi(async (request) => {
      expect(new URL(request.url).pathname).toBe('/api/gateway/v1/auth/forgot-password');
      expect(request.method).toBe('PUT');
      expect(await request.json()).toEqual({ email: 'buyer@example.test' });
      return jsonResponse({ message: 'If the account exists, a reset email is on its way.' });
    });
    const user = userEvent.setup();
    renderIntegration(<ForgotPassword />);

    await user.type(screen.getByPlaceholderText('Enter email'), '  buyer@example.test  ');
    await user.click(screen.getByRole('button', { name: 'SEND RESET LINK' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('If the account exists, a reset email is on its way.');
    expect(requests).toHaveLength(1);
  });

  it('submits matching new passwords with the token and renders completion state', async () => {
    const requests = mockApi(async (request) => {
      expect(new URL(request.url).pathname).toBe('/api/gateway/v1/auth/reset-password/reset-token-123');
      expect(request.method).toBe('PUT');
      expect(await request.json()).toEqual({ password: 'fresh-pass', confirmPassword: 'fresh-pass' });
      return jsonResponse({ message: 'Password updated successfully.' });
    });
    const user = userEvent.setup();
    renderIntegration(<ResetPassword />, { route: '/reset_password?token=reset-token-123' });

    await user.type(screen.getByLabelText('New password'), 'fresh-pass');
    await user.type(screen.getByLabelText('Confirm new password'), 'fresh-pass');
    await user.click(screen.getByRole('button', { name: 'RESET PASSWORD' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Password updated successfully.');
    expect(screen.getByRole('link', { name: 'Continue to sign in' })).toBeVisible();
    expect(requests).toHaveLength(1);
  });

  it('verifies the email token from the URL and displays the backend result', async () => {
    const requests = mockApi(async (request) => {
      expect(new URL(request.url).pathname).toBe('/api/gateway/v1/auth/verify-email');
      expect(request.method).toBe('PUT');
      expect(await request.json()).toEqual({ token: 'verify-token-456' });
      return jsonResponse({ message: 'Email verified successfully.', user: { id: 42, username: 'Buyer', emailVerified: 1 } });
    });
    renderIntegration(<ConfirmEmail />, { route: '/confirm_email?v_token=verify-token-456' });

    expect(await screen.findByRole('alert')).toHaveTextContent('Email verified successfully.');
    expect(screen.getByRole('link', { name: 'Continue to Home' })).toHaveAttribute('href', '/');
    expect(requests).toHaveLength(1);
  });

  it('does not send a verification request when the link has no token', async () => {
    const requests = mockApi(async () => jsonResponse({ message: 'unexpected' }));
    renderIntegration(<ConfirmEmail />, { route: '/confirm_email' });

    expect(await screen.findByRole('alert')).toHaveTextContent('This verification link is missing its token.');
    expect(requests).toHaveLength(0);
  });
});
