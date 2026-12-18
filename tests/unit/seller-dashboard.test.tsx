import { EventEmitter } from 'node:events';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { IOrderDocument } from 'src/features/order/interfaces/order.interface';
import ManageOrders from 'src/features/seller/components/dashboard/ManageOrders';
import DashboardMain from 'src/features/seller/components/dashboard/components/DashboardMain';
import type { SellerContextType } from 'src/features/seller/interfaces/seller.interface';
import { emptyGigData } from 'src/shared/utils/static-data';

const boundary = vi.hoisted(() => ({
  socket: null as unknown as EventEmitter,
  dispatch: vi.fn(),
  updateOrderCache: vi.fn()
}));
vi.mock('src/store/store', () => ({ useAppDispatch: () => boundary.dispatch }));
vi.mock('src/sockets/socket.service', () => ({
  socketService: { setupSocketConnection: () => boundary.socket }
}));
vi.mock('src/features/order/services/order.service', () => ({
  ordersApi: { util: { updateQueryData: boundary.updateOrderCache } }
}));
vi.mock('src/shared/gigs/GigCardItem', () => ({
  default: ({ gig }: { gig: { title: string; _id: string } }) => <p>{gig.title} ({gig._id})</p>
}));
vi.mock('react-sticky-box', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>
}));

const offer = { gigTitle: 'Client website', newDeliveryDate: '2026-12-04T12:00:00' };
const order = {
  orderId: 'order-1', offer, buyerUsername: 'Buyer', sellerId: 'seller-1',
  status: 'in progress', price: 50, buyerImage: 'buyer.png', gigCoverImage: 'gig.png', events: {}
} as IOrderDocument;

const renderDashboard = (element: ReactElement, context: Partial<SellerContextType> = {}) => render(
  <MemoryRouter initialEntries={['/seller-1/orders']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <Routes>
      <Route path="/:sellerId" element={<Outlet context={{ orders: [order], gigs: [], pausedGigs: [], ...context }} />}>
        <Route path="orders" element={element} />
      </Route>
      <Route path="/orders/:orderId/activities" element={<h1>Order activity</h1>} />
    </Routes>
  </MemoryRouter>
);

beforeEach(() => {
  vi.clearAllMocks();
  boundary.socket = new EventEmitter();
  boundary.updateOrderCache.mockReturnValue({ type: 'fixture/update-order-cache' });
});

describe('seller dashboard', () => {
  it('shows active, paused, and order tabs with the correct data', () => {
    renderDashboard(<DashboardMain />, {
      gigs: [{ ...emptyGigData, _id: 'live-gig', active: true, title: 'Active gig' }],
      pausedGigs: [{ ...emptyGigData, _id: 'paused-gig', active: false, title: 'Paused gig' }]
    });
    expect(screen.getByText('Active gig (live-gig)')).toBeVisible();
    fireEvent.click(screen.getByText('PAUSED'));
    expect(screen.getByText('Paused gig (paused-gig)')).toBeVisible();
    expect(screen.queryByText('Active gig (live-gig)')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('ACTIVE ORDERS'));
    expect(screen.getByRole('link', { name: 'View' })).toHaveAttribute('href', '/orders/order-1/activities');
    expect(screen.getByText('Buyer')).toBeVisible();
    fireEvent.click(screen.getByRole('link', { name: 'View' }));
    expect(screen.getByRole('heading', { name: 'Order activity' })).toBeVisible();
    expect(boundary.dispatch).toHaveBeenCalledWith(expect.objectContaining({ payload: 'home' }));
  });

  it('returns to active gigs from the paused tab', () => {
    renderDashboard(<DashboardMain />, {
      gigs: [{ ...emptyGigData, _id: 'live-gig', active: true, title: 'Active gig' }],
      pausedGigs: [{ ...emptyGigData, _id: 'paused-gig', active: false, title: 'Paused gig' }]
    });
    fireEvent.click(screen.getByText('PAUSED'));
    fireEvent.click(screen.getByText('ACTIVE GIGS'));
    expect(screen.getByText('Active gig (live-gig)')).toBeVisible();
    expect(screen.queryByText('Paused gig (paused-gig)')).toBeNull();
  });

  it('matches only the viewed seller’s notifications and replaces older order data', () => {
    const { unmount } = renderDashboard(<ManageOrders />);
    act(() => boundary.socket.emit('order notification', { ...order, sellerId: 'different-seller' }));
    expect(boundary.updateOrderCache).not.toHaveBeenCalled();
    const updated = { ...order, status: 'delivered' };
    act(() => boundary.socket.emit('order notification', updated));
    expect(boundary.updateOrderCache).toHaveBeenCalledWith('getOrdersBySellerId', 'seller-1', expect.any(Function));
    const [, , patch] = boundary.updateOrderCache.mock.calls[0];
    const cached = { orders: [order] };
    patch(cached);
    expect(cached.orders).toEqual([updated]);
    const newCache = { orders: [] };
    patch(newCache);
    expect(newCache.orders).toEqual([updated]);
    const missingOrders = {};
    expect(() => patch(missingOrders)).not.toThrow();
    expect(missingOrders).toEqual({});
    expect(boundary.dispatch).toHaveBeenCalledWith({ type: 'fixture/update-order-cache' });
    unmount();
    expect(boundary.socket.listenerCount('order notification')).toBe(0);
  });

  it('shows active, completed and cancelled rows in their own seller tabs', () => {
    renderDashboard(<ManageOrders />, { orders: [
      order,
      { ...order, orderId: 'order-2', status: 'completed', offer: { ...order.offer, gigTitle: 'Completed delivery' }, events: { ...order.events, orderDelivered: '2026-12-05' } },
      { ...order, orderId: 'order-3', status: 'cancelled', offer: { ...order.offer, gigTitle: 'Cancelled delivery' }, approvedAt: '2026-12-04' }
    ] });
    expect(screen.getByRole('link', { name: 'Client website' })).toBeVisible();
    fireEvent.click(screen.getByRole('link', { name: /^Completed/ }));
    expect(screen.getByRole('columnheader', { name: 'Delivered At' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Completed delivery' })).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Client website' })).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: /^Cancelled/ }));
    expect(screen.getByRole('columnheader', { name: 'Cancelled On' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Cancelled delivery' })).toBeVisible();
    fireEvent.click(screen.getByRole('link', { name: /^Active/ }));
    expect(screen.getByRole('link', { name: 'Client website' })).toBeVisible();
    fireEvent.click(screen.getByRole('link', { name: 'Client website' }));
    expect(screen.getByRole('heading', { name: 'Order activity' })).toBeVisible();
    expect(boundary.dispatch).toHaveBeenCalledWith(expect.objectContaining({ payload: 'home' }));
  });

  it('opens the cancellation confirmation and returns to the same order table when dismissed', () => {
    renderDashboard(<ManageOrders />);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel Order' }));
    expect(screen.getByText('Order Cancellation')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByText('Order Cancellation')).toBeNull();
    expect(screen.getByRole('link', { name: 'Client website' })).toBeVisible();
  });

  it.each([
    [{ isOrdersLoading: true }, 'status', 'Loading orders'],
    [{ isOrdersError: true }, 'alert', 'Could not load seller orders']
  ] as const)('shows a useful state while seller orders are unavailable', (context, role, message) => {
    renderDashboard(<ManageOrders />, context);
    expect(screen.getByRole(role)).toHaveTextContent(message);
  });
});
