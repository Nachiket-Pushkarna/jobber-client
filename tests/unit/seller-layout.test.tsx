import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import Seller from 'src/features/seller/components/dashboard/Seller';
import SellerDashboard from 'src/features/seller/components/dashboard/SellerDashboard';
import ManageEarnings from 'src/features/seller/components/dashboard/ManageEarnings';
import MobileSearch from 'src/shared/header/components/mobile/MobileHeaderSearchInput';
import { emptySellerData } from 'src/shared/utils/static-data';
import type { ReactNode } from 'react';
import type { RootState } from 'src/store/store';

const boundary = vi.hoisted(() => ({
  state: {} as RootState,
  seller: vi.fn(),
  active: vi.fn(),
  paused: vi.fn(),
  orders: vi.fn(),
  dispatch: vi.fn(),
}));
vi.mock('src/store/store', () => ({
  useAppSelector: (select: (state: RootState) => unknown) => select(boundary.state),
  useAppDispatch: () => boundary.dispatch,
}));
vi.mock('src/features/seller/services/seller.service', () => ({
  useGetSellerByIdQuery: boundary.seller,
}));
vi.mock('src/features/gigs/services/gigs.service', () => ({
  useGetGigsBySellerIdQuery: boundary.active,
  useGetSellerPausedGigsQuery: boundary.paused,
}));
vi.mock('src/features/order/services/order.service', () => ({
  useGetOrdersBySellerIdQuery: boundary.orders,
}));
vi.mock('src/shared/header/components/NotificationBell', () => ({
  default: () => <button>Notifications</button>,
}));
vi.mock('src/shared/header/components/HeaderSearchInput', () => ({
  default: () => <input aria-label="Search services" />,
}));
vi.mock('react-sticky-box', () => ({
  default: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock('src/shared/gigs/GigCardItem', () => ({
  default: ({ gig }: { gig: { title: string } }) => <article>{gig.title}</article>,
}));

const seller = {
  ...emptySellerData,
  _id: 'seller-1',
  username: 'Avi',
  totalEarnings: 200,
  completedJobs: 3,
  createdAt: '2024-01-01',
  responseTime: 1,
};
const delivered = {
  orderId: 'JO01',
  status: 'Delivered',
  buyerUsername: 'Buyer',
  price: 100,
  events: { orderDelivered: '2026-01-10' },
};
const inProgress = {
  orderId: 'JO02',
  status: 'in progress',
  buyerUsername: 'Buyer',
  price: 50,
  offer: { gigTitle: 'Active request', newDeliveryDate: '2026-01-15' },
  dateOrdered: '2026-01-10',
};

beforeEach(() => {
  vi.resetAllMocks();
  boundary.state = { authUser: { username: 'Avi' }, seller, buyer: {} } as RootState;
  boundary.seller.mockReturnValue({ isSuccess: true, data: { seller } });
  boundary.active.mockReturnValue({
    isSuccess: true,
    data: { gigs: [{ id: 'gig-1', title: 'Live gig', active: true }] },
  });
  boundary.paused.mockReturnValue({
    isSuccess: true,
    data: { gigs: [{ id: 'gig-2', title: 'Paused gig', active: false }] },
  });
  boundary.orders.mockReturnValue({ currentData: { orders: [delivered, inProgress] } });
});

function open(tab = 'seller_dashboard') {
  return render(
    <MemoryRouter
      initialEntries={['/avi/seller-1/' + tab]}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <Routes>
        <Route path="/:username/:sellerId" element={<Seller />}>
          <Route path="seller_dashboard" element={<SellerDashboard />} />
          <Route path="manage_earnings" element={<ManageEarnings />} />
        </Route>
        <Route path="/orders/:orderId/activities" element={<h1>Order activity</h1>} />
        <Route path="/" element={<h1>Buyer home</h1>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('seller route layout', () => {
  it('passes the seller ID to requests and displays active and paused gigs on separate tabs', () => {
    open();
    expect(boundary.orders).toHaveBeenCalledWith('seller-1', {
      skip: false,
      refetchOnMountOrArgChange: true,
    });
    expect(boundary.active).toHaveBeenCalledWith('seller-1');
    expect(boundary.paused).toHaveBeenCalledWith('seller-1');
    expect(screen.getByRole('link', { name: 'Create a new gig' })).toHaveAttribute(
      'href',
      '/manage_gigs/new/seller-1',
    );
    expect(screen.getByText('Live gig')).toBeVisible();
    fireEvent.click(screen.getByText('PAUSED'));
    expect(screen.getByText('Paused gig')).toBeVisible();
    expect(screen.queryByText('Live gig')).toBeNull();
  });

  it('opens the settings menu and navigates out of selling mode', async () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'profile image' }));
    expect(await screen.findByRole('link', { name: 'Settings' })).toHaveAttribute(
      'href',
      '/avi/edit',
    );
    fireEvent.click(screen.getByRole('link', { name: 'Switch to Buying' }));
    expect(screen.getByRole('heading', { name: 'Buyer home' })).toBeVisible();
    expect(boundary.dispatch).toHaveBeenCalledWith(expect.objectContaining({ payload: 'home' }));
  });

  it('opens the compact seller dashboard sidebar from the toolbar', () => {
    const { container } = open();
    fireEvent.click(container.querySelector('header label button')!);
    expect(screen.getByRole('link', { name: 'Seller Dashboard' })).toHaveAttribute(
      'href',
      '/avi/seller-1/seller_dashboard',
    );
  });

  it('links payouts to the completed order and shows the seller share', () => {
    open('manage_earnings');
    expect(screen.getByText('$200')).toBeVisible();
    expect(screen.getByText('$75')).toBeVisible();
    const table = within(screen.getByRole('table'));
    expect(table.getByText('US $80')).toBeVisible();
    expect(table.queryByRole('link', { name: 'JO02' })).toBeNull();
    fireEvent.click(table.getByRole('link', { name: 'JO01' }));
    expect(screen.getByRole('heading', { name: 'Order activity' })).toBeVisible();
  });

  it('displays an empty payouts table when the seller has no orders', () => {
    boundary.orders.mockReturnValue({ isFetching: true });
    open('manage_earnings');
    expect(screen.getByText('No active orders to show.')).toBeVisible();
    expect(screen.getByText('$0')).toBeVisible();
  });

  it('opens the sidebar from the compact search header and dispatches home navigation from its logo', () => {
    const showSidebar = vi.fn();
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <MobileSearch setOpenSidebar={showSidebar} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button'));
    expect(showSidebar).toHaveBeenCalledWith(true);
    fireEvent.click(screen.getByRole('link', { name: 'Jobber' }));
    expect(boundary.dispatch).toHaveBeenCalledWith(expect.objectContaining({ payload: 'home' }));
    expect(screen.getByRole('textbox', { name: 'Search services' })).toBeVisible();
  });
});
