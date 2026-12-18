import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import SettingsDropdown from 'src/shared/header/components/SettingsDropdown';
import DashboardHeaderSideBar from 'src/shared/header/components/mobile/DashboardHeaderSideBar';
import HeaderSideBar from 'src/shared/header/components/mobile/HeaderSideBar';
import HomeHeaderSideBar from 'src/shared/header/components/mobile/HomeHeaderSideBar';
import type { IHeaderModalProps } from 'src/shared/header/interfaces/header.interface';
import type { RootState } from 'src/store/store';
import type { ReactElement } from 'react';

const boundary = vi.hoisted(() => ({
  state: {} as RootState,
  dispatch: vi.fn(),
  logout: vi.fn(),
}));

vi.mock('src/store/store', () => ({
  useAppDispatch: () => boundary.dispatch,
  useAppSelector: (select: (state: RootState) => unknown) => select(boundary.state),
}));

vi.mock('src/shared/utils/utils.service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('src/shared/utils/utils.service')>()),
  applicationLogout: boundary.logout,
}));

function Location() {
  return <output aria-label="Current page">{useLocation().pathname.replaceAll(' ', '%20')}</output>;
}

function show(component: ReactElement) {
  return render(
    <MemoryRouter
      initialEntries={['/avi%20rawat/edit']}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      {component}
      <Location />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  boundary.state = {
    authUser: { username: 'Avi Rawat', profilePicture: 'avi.png' },
    buyer: { _id: 'buyer-1', username: 'Avi Rawat', isSeller: false },
    seller: {},
  } as RootState;
  boundary.dispatch.mockReset();
  boundary.logout.mockReset();
});

describe('mobile and account navigation', () => {
  it.each([
    ['Sign In', false, true, null],
    ['Sign Up', true, false, null],
    ['Become a Seller', true, false, 'true'],
  ] as const)('opens the correct public modal for %s', (action, register, login, sellerFlag) => {
    let modal: IHeaderModalProps = { login: false, register: false, forgotPassword: false };
    const update = (
      next: IHeaderModalProps | ((previous: IHeaderModalProps) => IHeaderModalProps),
    ) => {
      modal = typeof next === 'function' ? next(modal) : next;
    };
    const close = vi.fn();
    show(
      <HeaderSideBar
        setShowLoginModal={update}
        setShowRegisterModal={update}
        setOpenSidebar={close}
      />,
    );
    fireEvent.click(screen.getByText(action));
    expect(modal).toEqual({ register, login, forgotPassword: false });
    expect(close).toHaveBeenCalledWith(false);
    expect(localStorage.getItem('becomeASeller')).toBe(sellerFlag);
  });

  it('expands categories in the public menu and closes on backdrop clicks', async () => {
    const close = vi.fn();
    const { container } = show(
      <HeaderSideBar
        setShowLoginModal={vi.fn()}
        setShowRegisterModal={vi.fn()}
        setOpenSidebar={close}
      />,
    );
    expect(screen.queryByText('Programming & Tech')).toBeNull();
    fireEvent.click(screen.getByText('Browse Categories'));
    expect(await screen.findByText('Programming & Tech')).toBeVisible();
    fireEvent.click(container.firstElementChild!);
    expect(close).toHaveBeenCalledWith(false);
  });

  it.each([HomeHeaderSideBar, DashboardHeaderSideBar])(
    'closes only when the signed-in sidebar backdrop is clicked',
    (Sidebar) => {
      const close = vi.fn();
      const { container } = show(<Sidebar setOpenSidebar={close} />);
      fireEvent.click(screen.getByText('Avi Rawat'));
      expect(close).not.toHaveBeenCalled();
      fireEvent.click(container.firstElementChild!);
      expect(close).toHaveBeenCalledExactlyOnceWith(false);
    },
  );

  it.each([
    ['Home', '/'],
    ['Inbox', '/inbox'],
    ['Orders', '/users/avi%20rawat/buyer-1/orders'],
    ['Become a Seller', '/seller_onboarding'],
  ])('takes a buyer from the sidebar to %s', (link, path) => {
    const close = vi.fn();
    show(<HomeHeaderSideBar setOpenSidebar={close} />);
    fireEvent.click(screen.getByRole('link', { name: link }));
    expect(screen.getByLabelText('Current page')).toHaveTextContent(path);
    expect(close).toHaveBeenCalledWith(false);
  });

  it.each(['Orders', 'Switch to Selling'])('uses the seller dashboard for %s', (link) => {
    boundary.state.seller = { ...boundary.state.seller, _id: 'seller-1', username: 'Avi Rawat' };
    const close = vi.fn();
    show(<HomeHeaderSideBar setOpenSidebar={close} />);
    expect(screen.queryByRole('link', { name: 'Become a Seller' })).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: link }));
    expect(screen.getByLabelText('Current page')).toHaveTextContent(
      '/avi%20rawat/seller-1/seller_dashboard',
    );
    expect(boundary.dispatch).toHaveBeenCalledWith(
      expect.objectContaining({ payload: 'sellerDashboard' }),
    );
    expect(close).toHaveBeenCalledWith(false);
  });

  it('opens categories and keeps Settings absolute when already on Settings', async () => {
    show(<HomeHeaderSideBar setOpenSidebar={vi.fn()} />);
    fireEvent.click(screen.getByText('Browse Categories'));
    const category = await screen.findByRole('link', { name: 'Graphics & Design' });
    expect(category.getAttribute('href')).toMatch(/^\/categories\//);
    fireEvent.click(category);
    expect(screen.getByLabelText('Current page')).toHaveTextContent('/categories/');
    fireEvent.click(screen.getByText('Your Settings'));
    const settings = await screen.findByRole('link', { name: 'Settings' });
    fireEvent.click(settings);
    fireEvent.click(screen.getByRole('link', { name: 'Settings' }));
    expect(screen.getByLabelText('Current page')).toHaveTextContent(/^\/avi%20rawat\/edit$/);
    expect(boundary.dispatch).toHaveBeenLastCalledWith(expect.objectContaining({ payload: false }));
  });

  it.each([
    ['Seller Dashboard', '/avi%20rawat/seller-1/seller_dashboard'],
    ['Orders', '/avi%20rawat/seller-1/manage_orders'],
    ['Earnings', '/avi%20rawat/seller-1/manage_earnings'],
    ['Switch to Buying', '/'],
    ['Settings', '/avi%20rawat/edit'],
  ])('takes a seller from the dashboard sidebar to %s', (link, path) => {
    boundary.state.seller = { ...boundary.state.seller, _id: 'seller-1', username: 'Avi Rawat' };
    const close = vi.fn();
    show(<DashboardHeaderSideBar setOpenSidebar={close} />);
    fireEvent.click(screen.getByRole('link', { name: link }));
    expect(screen.getByLabelText('Current page').textContent).toBe(path);
    expect(close).toHaveBeenCalledWith(false);
  });

  it.each([HomeHeaderSideBar, DashboardHeaderSideBar])(
    'closes the sidebar and invokes app logout',
    (Sidebar) => {
      const close = vi.fn();
      show(<Sidebar setOpenSidebar={close} />);
      fireEvent.click(screen.getByText('Logout'));
      expect(close).toHaveBeenCalledWith(false);
      expect(boundary.logout).toHaveBeenCalledWith(boundary.dispatch, expect.any(Function));
    },
  );

  it.each([
    ['Add a new gig', '/manage_gigs/new/seller-1'],
    ['Dashboard', '/users/Avi%20Rawat/buyer-1/orders'],
    ['Profile', '/seller_profile/avi%20rawat/seller-1/edit'],
    ['Settings', '/avi%20rawat/edit'],
  ])('closes the account menu when navigating to %s', (name, path) => {
    const close = vi.fn();
    const { authUser, buyer, seller } = boundary.state;
    show(
      <SettingsDropdown
        authUser={authUser}
        buyer={buyer}
        seller={{ ...seller, username: 'Avi Rawat', _id: 'seller-1' }}
        type="buyer"
        setIsDropdownOpen={close}
      />,
    );
    fireEvent.click(screen.getByRole('link', { name }));
    expect(screen.getByLabelText('Current page').textContent).toBe(path);
    expect(close).toHaveBeenCalledWith(false);
  });

  it('limits the seller-mode menu to settings and logout', () => {
    const close = vi.fn();
    show(
      <SettingsDropdown
        authUser={boundary.state.authUser}
        type="seller"
        setIsDropdownOpen={close}
      />,
    );
    expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual(['Settings']);
    fireEvent.click(screen.getByText('Sign out'));
    expect(close).toHaveBeenCalledWith(false);
    expect(boundary.logout).toHaveBeenCalledTimes(1);
  });
});
