import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import NotificationBell from 'src/shared/header/components/NotificationBell';
import { addAuthUser } from 'src/features/auth/reducers/auth.reducer';
import { updateLogout } from 'src/features/auth/reducers/logout.reducer';
import { mockApi, jsonResponse, renderIntegration } from './testHarness';

const buyer = {
  id: 42,
  username: 'Nachiket22',
  email: 'nachiket@example.test',
  emailVerified: 1,
  profilePicture: 'https://example.test/buyer.jpg',
  country: 'India'
};

describe('notification interaction integration', () => {
  it('loads an order alert, marks it read, and navigates to that order’s activity route', async () => {
    const notification = {
      _id: 'notification-1',
      orderId: 'JO12345678901',
      senderUsername: 'Avi Rawat',
      receiverUsername: 'Nachiket22',
      senderPicture: 'https://example.test/avi.jpg',
      receiverPicture: buyer.profilePicture,
      message: 'requested a delivery extension',
      createdAt: '2026-12-03T10:00:00.000Z',
      isRead: false
    };
    const requests = mockApi(async (request) => {
      const url = new URL(request.url);
      if (request.method === 'GET' && url.pathname.endsWith('/order/notification/Nachiket22')) {
        return jsonResponse({ notifications: [notification] });
      }
      if (request.method === 'PUT' && url.pathname.endsWith('/order/notification/mark-as-read')) {
        return jsonResponse({ message: 'Notification marked as read.' });
      }
      return jsonResponse({ message: `Unexpected request: ${request.method} ${url.pathname}` }, 404);
    });
    const { store } = renderIntegration(
      <Routes>
        <Route path="/" element={<NotificationBell />} />
        <Route path="/orders/:orderId/activities" element={<h1>Order activity destination</h1>} />
      </Routes>
    );
    store.dispatch(addAuthUser({ authInfo: buyer }));
    store.dispatch(updateLogout(false));
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Notifications (unread)' }));
    const alertLink = await screen.findByRole('link', { name: /Avi Rawat requested a delivery extension/ });
    expect(alertLink).toHaveAttribute('href', '/orders/JO12345678901/activities');
    await user.click(alertLink);

    expect(await screen.findByRole('heading', { name: 'Order activity destination' })).toBeVisible();
    await waitFor(() => expect(requests.some((request) => request.method === 'PUT')).toBe(true));
    const markReadRequest = requests.find((request) => request.method === 'PUT');
    expect(await markReadRequest!.clone().json()).toEqual({ notificationId: 'notification-1' });
  });
});
