import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import BuyerDashboard from 'src/features/buyer/components/BuyerDashboard';
import NotificationBell from 'src/shared/header/components/NotificationBell';

const boundary = vi.hoisted(() => ({
  dispatch: vi.fn(),
  ordersQuery: vi.fn(),
  notificationsQuery: vi.fn(),
  markRead: vi.fn(),
  refetch: vi.fn(),
  signedOut: false
}));

vi.mock('src/store/store', () => ({
  useAppDispatch: () => boundary.dispatch,
  useAppSelector: (selector: (state: unknown) => unknown) => selector({
    authUser: { username: 'Buyer' }, logout: boundary.signedOut
  })
}));
vi.mock('src/features/order/services/order.service', () => ({
  useGetOrdersByBuyerIdQuery: (...args: unknown[]) => boundary.ordersQuery(...args)
}));
vi.mock('src/features/order/services/notification.service', () => ({
  useGetNotificationsByIdQuery: (...args: unknown[]) => boundary.notificationsQuery(...args),
  useMarkUnreadNotificationMutation: () => [boundary.markRead]
}));

const routerOptions = { v7_startTransition: true, v7_relativeSplatPath: true };
const date = '2026-12-04T12:00:00';
const order = { price: 50, offer: { newDeliveryDate: date }, dateOrdered: date, approvedAt: date, gigCoverImage: 'gig.png' };
const newNotification = {
  _id: 'notification-new', orderId: 'order-1', senderUsername: 'Seller', receiverUsername: 'Buyer',
  message: 'requested a delivery extension', createdAt: '2026-12-04T15:00:00Z', isRead: false
};
const oldNotification = {
  _id: 'notification-old', conversationId: 'conversation-1', senderUsername: 'Buyer', receiverUsername: 'Avi Rawat',
  message: 'sent a custom offer', createdAt: '2026-12-03T15:00:00Z', isRead: true
};
const renderBuyer = () => render(
  <MemoryRouter initialEntries={['/users/buyer/buyer-1/orders']} future={routerOptions}>
    <Routes><Route path="/users/:username/:buyerId/orders" element={<BuyerDashboard />} /></Routes>
  </MemoryRouter>
);
const renderBell = () => render(
  <MemoryRouter future={routerOptions}>
    <Routes>
      <Route path="/" element={<NotificationBell />} />
      <Route path="/orders/:orderId/activities" element={<h1>Order activity</h1>} />
    </Routes>
  </MemoryRouter>
);

beforeEach(() => {
  vi.clearAllMocks();
  boundary.signedOut = false;
  boundary.markRead.mockReturnValue({ unwrap: async () => ({}) });
});

describe('buyer orders and notifications', () => {
  it('shows active and delivered orders together and switches completed and cancelled tabs', async () => {
    boundary.ordersQuery.mockReturnValue({ currentData: { orders: [
      { ...order, orderId: 'order-1', gigBasicTitle: 'Build React page', status: 'IN PROGRESS' },
      { ...order, orderId: 'order-2', gigBasicTitle: 'Delivered website', status: 'delivered' },
      { ...order, orderId: 'order-3', gigBasicTitle: 'Finished website', status: 'completed' },
      { ...order, orderId: 'order-4', gigBasicTitle: 'Cancelled website', status: 'cancelled' }
    ] } });
    renderBuyer();
    expect(boundary.ordersQuery).toHaveBeenCalledWith('buyer-1', { skip: false });
    expect(screen.getByRole('link', { name: 'Build React page' })).toHaveAttribute('href', '/orders/order-1/activities');
    expect(screen.getByRole('link', { name: 'Delivered website' })).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Finished website' })).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('link', { name: /Completed 1/i }));
    expect(screen.getByRole('link', { name: 'Finished website' })).toBeVisible();
    await userEvent.setup().click(screen.getByRole('link', { name: /Cancelled 1/i }));
    expect(screen.getByRole('link', { name: 'Cancelled website' })).toBeVisible();
    await userEvent.setup().click(screen.getByRole('link', { name: /Active 2/i }));
    expect(screen.getByRole('link', { name: 'Build React page' })).toBeVisible();
  });

  it('offers retry after an order-list error', () => {
    boundary.ordersQuery.mockReturnValue({ isError: true, refetch: boundary.refetch });
    renderBuyer();
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load your orders.');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(boundary.refetch).toHaveBeenCalledOnce();
  });

  it('shows unread notifications newest first and opens the order activity when selected', async () => {
    boundary.notificationsQuery.mockReturnValue({
      currentData: { notifications: [oldNotification, newNotification] }, refetch: boundary.refetch
    });
    const browser = userEvent.setup();
    renderBell();
    await browser.click(screen.getByRole('button', { name: 'Notifications (unread)' }));
    expect(boundary.refetch).toHaveBeenCalledOnce();
    const links = await screen.findAllByRole('link');
    expect(links[0]).toHaveTextContent('Seller requested a delivery extension');
    expect(links[1]).toHaveAttribute('href', '/inbox/avi%20rawat/conversation-1');
    await browser.click(links[0]);
    expect(await screen.findByRole('heading', { name: 'Order activity' })).toBeVisible();
    expect(boundary.markRead).toHaveBeenCalledWith('notification-new');
  });

  it('skips notification polling when signed out', () => {
    boundary.signedOut = true;
    boundary.notificationsQuery.mockReturnValue({});
    renderBell();
    expect(boundary.notificationsQuery).toHaveBeenCalledWith('Buyer', expect.objectContaining({ skip: true }));
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
