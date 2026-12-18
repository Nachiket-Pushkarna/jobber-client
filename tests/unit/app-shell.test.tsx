import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import AppPage from 'src/features/AppPage';
import ProtectedRoute from 'src/features/ProtectedRoute';
import HomeHeader from 'src/shared/header/components/HomeHeader';
import type { RootState } from 'src/store/store';
import type { ReactElement } from 'react';

const boundary = vi.hoisted(() => ({
  state: {} as RootState,
  authQuery: {} as {
    data?: { user: RootState['authUser'] };
    isError?: boolean;
    isLoading?: boolean;
    isFetching?: boolean;
  },
  buyerQuery: {} as { data?: { buyer: RootState['buyer'] }; isLoading?: boolean },
  sellerQuery: {} as { data?: { seller: RootState['seller'] }; isLoading?: boolean },
  dispatch: vi.fn(),
  logout: vi.fn(),
  resend: vi.fn(),
  unwrap: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  refetchNotifications: vi.fn(),
}));

vi.mock('src/store/store', () => ({
  useAppDispatch: () => boundary.dispatch,
  useAppSelector: (select: (state: RootState) => unknown) => select(boundary.state),
}));
vi.mock('src/features/auth/services/auth.service', () => ({
  useCheckCurrentUserQuery: () => boundary.authQuery,
  useResendEmailMutation: () => [boundary.resend],
}));
vi.mock('src/features/buyer/services/buyer.service', () => ({
  useGetCurrentBuyerByUsernameQuery: () => boundary.buyerQuery,
}));
vi.mock('src/features/seller/services/seller.service', () => ({
  useGetSellerByUsernameQuery: () => boundary.sellerQuery,
}));
vi.mock('src/features/index', () => ({ default: () => <h1>Explore Jobber</h1> }));
vi.mock('src/features/home/components/Home', () => ({ default: () => <h1>Welcome back</h1> }));
vi.mock('src/shared/page-loader/CircularPageLoader', () => ({
  default: () => <div role="status">Loading account</div>,
}));
vi.mock('src/features/order/services/notification.service', () => ({
  useGetNotificationsByIdQuery: () => ({ refetch: boundary.refetchNotifications }),
  useMarkUnreadNotificationMutation: () => [vi.fn()],
}));
vi.mock('src/shared/header/components/MessageDropDown', () => ({
  default: () => <h2>Inbox preview</h2>,
}));
vi.mock('src/shared/header/components/HeaderSearchInput', () => ({
  default: () => <input aria-label="Search services" />,
}));
vi.mock('src/shared/utils/utils.service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('src/shared/utils/utils.service')>()),
  applicationLogout: boundary.logout,
  showErrorToast: boundary.error,
  showSuccessToast: boundary.success,
}));

function Location() {
  return <output aria-label="Current route">{useLocation().pathname}</output>;
}

function show(component: ReactElement) {
  return render(
    <MemoryRouter
      initialEntries={['/inbox']}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      {component}
      <Location />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  boundary.state = {
    authUser: {
      id: 5,
      username: 'Avi Rawat',
      email: 'avi@example.com',
      profilePicture: 'avi.png',
      emailVerified: 1,
    },
    buyer: { _id: 'buyer-1', username: 'Avi Rawat' },
    seller: {},
    header: 'home',
    notification: { hasUnreadMessage: false },
    showCategoryContainer: true,
    logout: false,
  } as RootState;
  boundary.authQuery = {};
  boundary.buyerQuery = {};
  boundary.sellerQuery = {};
  boundary.resend.mockReturnValue({ unwrap: boundary.unwrap });
  boundary.unwrap.mockResolvedValue({ user: boundary.state.authUser });
});

describe('app session and route guard', () => {
  it('shows the public landing page without an authenticated user ID', () => {
    boundary.state.authUser = { id: null };
    show(<AppPage />);
    expect(screen.getByRole('heading', { name: 'Explore Jobber' })).toBeVisible();
  });

  it.each(['buyer', 'seller'])('waits for the %s profile to load', (loading) => {
    boundary.buyerQuery = { isLoading: loading === 'buyer' };
    boundary.sellerQuery = { isLoading: loading === 'seller' };
    show(<AppPage />);
    expect(screen.getByText('Loading account')).toBeVisible();
    expect(screen.queryByText('Welcome back')).toBeNull();
  });

  it('stores the session, buyer and seller data and resumes seller onboarding', () => {
    const buyer = { ...boundary.state.buyer, isSeller: false };
    const seller = { ...boundary.state.seller, _id: 'seller-1' };
    boundary.authQuery = { data: { user: boundary.state.authUser } };
    boundary.buyerQuery = { data: { buyer } };
    boundary.sellerQuery = { data: { seller } };
    localStorage.setItem('becomeASeller', 'true');
    show(<AppPage />);
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
    expect(screen.getByLabelText('Current route')).toHaveTextContent('/seller_onboarding');
    for (const payload of [buyer, seller]) {
      expect(boundary.dispatch).toHaveBeenCalledWith(expect.objectContaining({ payload }));
    }
  });

  it('logs out an expired session after the request is finished', () => {
    boundary.authQuery = { isError: true };
    show(<AppPage />);
    expect(boundary.logout).toHaveBeenCalledWith(boundary.dispatch, expect.any(Function));
  });

  it('keeps a pending protected route blank and opens it after verification', () => {
    const route = (
      <ProtectedRoute>
        <main>Private content</main>
      </ProtectedRoute>
    );
    const { rerender } = show(route);
    expect(screen.queryByText('Private content')).toBeNull();
    boundary.authQuery = { data: { user: boundary.state.authUser } };
    rerender(
      <MemoryRouter
        initialEntries={['/inbox']}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        {route}
        <Location />
      </MemoryRouter>,
    );
    expect(screen.getByRole('main')).toHaveTextContent('Private content');
    expect(screen.getAllByRole('link', { name: 'Jobber' }).length).toBeGreaterThan(0);
  });

  it('hides the home header when a protected route provides its own layout', () => {
    boundary.authQuery = { data: { user: boundary.state.authUser } };
    boundary.buyerQuery = { data: { buyer: boundary.state.buyer } };
    show(
      <ProtectedRoute showHomeHeader={false}>
        <main>Seller content</main>
      </ProtectedRoute>,
    );
    expect(screen.getByRole('main')).toHaveTextContent('Seller content');
    expect(screen.queryByRole('link', { name: 'Jobber' })).toBeNull();
    expect(boundary.dispatch).toHaveBeenCalledWith(
      expect.objectContaining({ payload: boundary.state.buyer }),
    );
  });

  it('does not render protected content after session verification fails', () => {
    boundary.authQuery = { isError: true };
    show(
      <ProtectedRoute>
        <main>Private content</main>
      </ProtectedRoute>,
    );
    expect(screen.queryByRole('main')).toBeNull();
    expect(boundary.logout).toHaveBeenCalledOnce();
  });
});

describe('authenticated header', () => {
  it('keeps notifications, inbox and account menus mutually exclusive', async () => {
    const browser = userEvent.setup();
    show(<HomeHeader />);
    const inbox = screen.getByRole('button', { name: 'Inbox' });
    const notifications = screen.getAllByRole('button', { name: 'Notifications' }).at(-1)!;
    const account = screen.getByRole('button', { name: /Avi Rawat/ });

    await browser.click(inbox);
    expect(screen.getByRole('heading', { name: 'Inbox preview' })).toBeVisible();
    await browser.click(notifications);
    expect(screen.getByRole('heading', { name: 'Notifications' })).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Inbox preview' })).toBeNull();
    expect(inbox).toHaveAttribute('aria-expanded', 'false');

    await browser.click(inbox);
    expect(screen.getByRole('heading', { name: 'Inbox preview' })).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Notifications' })).toBeNull();
    await browser.click(account);
    expect(screen.getByRole('link', { name: 'Settings' })).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Inbox preview' })).toBeNull();
    await browser.click(notifications);
    expect(screen.queryByRole('link', { name: 'Settings' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Notifications' })).toBeVisible();

    await browser.keyboard('{Escape}');
    expect(screen.queryByRole('heading', { name: 'Notifications' })).toBeNull();
    await browser.click(inbox);
    await browser.click(screen.getByLabelText('Current route'));
    expect(screen.queryByRole('heading', { name: 'Inbox preview' })).toBeNull();
  });

  it.each([false, true])('shows the correct Orders link (seller = %s)', (seller) => {
    if (seller)
      boundary.state.seller = { ...boundary.state.seller, _id: 'seller-1', username: 'Avi Rawat' };
    show(<HomeHeader showCategoryContainer />);
    expect(
      screen.getByRole('link', { name: seller ? 'Switch to Selling' : 'Become a Seller' }),
    ).toBeVisible();
    expect(screen.getByRole('link', { name: 'Graphics & Design' })).toBeVisible();
    fireEvent.click(screen.getByRole('link', { name: 'Orders' }));
    expect(screen.getByLabelText('Current route')).toHaveTextContent(
      seller ? '/avi rawat/seller-1/seller_dashboard' : '/users/avi rawat/buyer-1/orders',
    );
  });

  it('replaces the inbox popover when the account menu opens', async () => {
    boundary.state.notification = { hasUnreadMessage: true };
    const { container } = show(<HomeHeader />);
    const inboxButton = container.querySelector('button.relative.px-4');
    expect(inboxButton).not.toBeNull();
    fireEvent.click(inboxButton!);
    expect(await screen.findByRole('heading', { name: 'Inbox preview' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /Avi Rawat/ }));
    expect(await screen.findByRole('link', { name: 'Settings' })).toBeVisible();
    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'Inbox preview' })).toBeNull(),
    );
  });

  it('opens the mobile account sidebar from the header', () => {
    const { container } = show(<HomeHeader />);
    const mobileButton = container.querySelector('header label[for="hbr"] button');
    expect(mobileButton).not.toBeNull();
    fireEvent.click(mobileButton!);
    expect(screen.getByText('Your Settings')).toBeVisible();
  });

  it('opens navigation from the compact header and returns home from the desktop logo', () => {
    const { container } = show(<HomeHeader />);
    const compactMenu = container.querySelector('.md\\:hidden label button')!;
    fireEvent.click(compactMenu);
    expect(screen.getByText('Your Settings')).toBeVisible();
    const logo = screen.getAllByRole('link', { name: 'Jobber' })[0];
    fireEvent.click(logo);
    expect(screen.getByLabelText('Current route').textContent).toBe('/');
    expect(boundary.dispatch).toHaveBeenCalledWith(expect.objectContaining({ payload: true }));
  });

  it('scrolls the category strip and returns home from its mobile logo', () => {
    const { container } = show(<HomeHeader showCategoryContainer />);
    const track = screen.getByRole('link', { name: 'Graphics & Design' }).parentElement!
      .parentElement!;
    Object.defineProperties(track, { scrollWidth: { value: 2500 }, clientWidth: { value: 500 } });
    fireEvent.click(track.nextElementSibling!);
    expect(track.scrollLeft).toBe(1000);
    fireEvent.click(track.previousElementSibling!);
    expect(track.scrollLeft).toBe(0);
    const mobileLogo = container.querySelector('.md\\:hidden a');
    expect(mobileLogo).not.toBeNull();
    fireEvent.click(mobileLogo!);
    expect(screen.getByLabelText('Current route').textContent).toBe('/');
    expect(boundary.dispatch).toHaveBeenCalledWith(expect.objectContaining({ payload: 'home' }));
  });

  it('switches from the public header to the seller dashboard', () => {
    boundary.state.seller = { ...boundary.state.seller, _id: 'seller-1', username: 'Avi Rawat' };
    show(<HomeHeader />);
    fireEvent.click(screen.getByRole('link', { name: 'Switch to Selling' }));
    expect(screen.getByLabelText('Current route')).toHaveTextContent(
      '/avi rawat/seller-1/seller_dashboard',
    );
    expect(boundary.dispatch).toHaveBeenCalledWith(
      expect.objectContaining({ payload: 'sellerDashboard' }),
    );
  });

  it.each([false, true])('handles resending verification (request fails = %s)', async (fails) => {
    boundary.state.authUser = { ...boundary.state.authUser, emailVerified: 0 };
    if (fails) boundary.unwrap.mockRejectedValue(new Error('Failed to send'));
    show(<HomeHeader />);
    fireEvent.click(screen.getByText('Resend email'));
    expect(boundary.resend).toHaveBeenCalledWith({ userId: 5, email: 'avi@example.com' });
    await waitFor(() =>
      expect(fails ? boundary.error : boundary.success).toHaveBeenCalledWith(
        fails ? 'Error sending email.' : 'Email sent successfully.',
      ),
    );
  });
});
