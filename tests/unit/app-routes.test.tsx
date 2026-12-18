import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Outlet } from 'react-router-dom';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import App from 'src/App';

vi.mock('src/features/AppPage', () => ({ default: () => <h1>Landing page</h1> }));
vi.mock('src/features/auth/components/ConfirmEmail', () => ({
  default: () => <h1>Confirm email</h1>,
}));
vi.mock('src/features/auth/components/ResetPassword', () => ({
  default: () => <h1>Reset password</h1>,
}));
vi.mock('src/features/home/components/Home', () => ({ default: () => <h1>Home</h1> }));
vi.mock('src/features/buyer/components/BuyerDashboard', () => ({
  default: () => <h1>Buyer orders</h1>,
}));
vi.mock('src/features/seller/components/AddSeller', () => ({ default: () => <h1>New seller</h1> }));
vi.mock('src/features/seller/components/profile/CurrentSellerProfile', () => ({
  default: () => <h1>Profile editor</h1>,
}));
vi.mock('src/features/seller/components/profile/SellerProfile', () => ({
  default: () => <h1>Public seller profile</h1>,
}));
vi.mock('src/features/seller/components/dashboard/SellerDashboard', () => ({
  default: () => <h1>Seller dashboard</h1>,
}));
vi.mock('src/features/seller/components/dashboard/ManageOrders', () => ({
  default: () => <h1>Manage orders</h1>,
}));
vi.mock('src/features/seller/components/dashboard/ManageEarnings', () => ({
  default: () => <h1>Manage earnings</h1>,
}));
vi.mock('src/features/gigs/components/AddGig', () => ({ default: () => <h1>New gig</h1> }));
vi.mock('src/features/gigs/components/view/GigView', () => ({
  default: () => <h1>Gig details</h1>,
}));
vi.mock('src/features/gigs/components/EditGig', () => ({ default: () => <h1>Gig editor</h1> }));
vi.mock('src/features/chat/Chat', () => ({ default: () => <h1>Inbox</h1> }));
vi.mock('src/features/order/components/Checkout', () => ({ default: () => <h1>Checkout</h1> }));
vi.mock('src/features/order/components/Requirement', () => ({
  default: () => <h1>Order requirements</h1>,
}));
vi.mock('src/features/order/components/Order', () => ({ default: () => <h1>Order activity</h1> }));
vi.mock('src/features/settings/components/ChangePassword', () => ({
  default: () => <h1>Change password</h1>,
}));
vi.mock('src/features/ProtectedRoute', () => ({
  default: ({
    children,
    showHomeHeader = true,
  }: {
    children: ReactNode;
    showHomeHeader?: boolean;
  }) => <section aria-label={showHomeHeader ? 'Buyer route' : 'Seller route'}>{children}</section>,
}));
vi.mock('src/features/seller/components/dashboard/Seller', () => ({ default: () => <Outlet /> }));
vi.mock('src/features/gigs/components/gigs/Gigs', () => ({
  default: ({ type }: { type: string }) => (
    <h1>{type === 'search' ? 'Search results' : 'Category results'}</h1>
  ),
}));

function open(path: string, previous?: string) {
  return render(
    <MemoryRouter
      initialEntries={previous ? [previous, path] : [path]}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <App />
    </MemoryRouter>,
  );
}

describe('frontend route wiring', () => {
  it.each([
    ['/', 'Landing page'],
    ['/confirm_email?token=test', 'Confirm email'],
    ['/reset_password?token=test', 'Reset password'],
  ])('opens public URL %s', (path, page) => {
    open(path);
    expect(screen.getByRole('heading', { name: page })).toBeVisible();
    expect(screen.queryByRole('region', { name: /route$/ })).toBeNull();
  });

  it.each([
    ['/users/avi/buyer-1/orders', 'Buyer orders'],
    ['/seller_onboarding', 'New seller'],
    ['/seller_profile/avi/seller-1/edit', 'Profile editor'],
    ['/seller_profile/avi/seller-1/view', 'Public seller profile'],
    ['/manage_gigs/new/seller-1', 'New gig'],
    ['/manage_gigs/edit/gig-1', 'Gig editor'],
    ['/gig/avi/website/seller-1/gig-1/view', 'Gig details'],
    ['/categories/design', 'Category results'],
    ['/search/gigs?query=website', 'Search results'],
    ['/inbox', 'Inbox'],
    ['/inbox/buyer/thread-1', 'Inbox'],
    ['/gig/checkout/gig-1', 'Checkout'],
    ['/gig/order/requirement/gig-1', 'Order requirements'],
    ['/orders/JO-1/activities', 'Order activity'],
    ['/avi%20rawat/edit', 'Change password'],
  ])('renders %s within the buyer route guard', (path, page) => {
    open(path);
    expect(screen.getByRole('region', { name: 'Buyer route' })).toContainElement(
      screen.getByRole('heading', { name: page }),
    );
  });

  it.each([
    ['/avi/seller-1/seller_dashboard', 'Seller dashboard'],
    ['/avi/seller-1/manage_orders', 'Manage orders'],
    ['/avi/seller-1/manage_earnings', 'Manage earnings'],
  ])('renders %s in the seller layout without the buyer header', (path, page) => {
    open(path);
    expect(screen.getByRole('region', { name: 'Seller route' })).toContainElement(
      screen.getByRole('heading', { name: page }),
    );
    expect(screen.queryByRole('region', { name: 'Buyer route' })).toBeNull();
  });

  it('shows the 404 screen and returns to the last valid page', () => {
    open('/missing/route/example', '/inbox');
    expect(screen.getByText('Error 404: Page Not Found')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Back Home' }));
    expect(screen.getByRole('heading', { name: 'Inbox' })).toBeVisible();
  });
});
