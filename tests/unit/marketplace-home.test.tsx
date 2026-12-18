import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import Home from 'src/features/home/components/Home';
import Index from 'src/features/index';
import Header from 'src/shared/header/components/Header';
import TopGigsView from 'src/shared/gigs/TopGigsView';
import { emptyGigData } from 'src/shared/utils/static-data';
import type { RootState } from 'src/store/store';
import type { ReactElement } from 'react';

const boundary = vi.hoisted(() => ({
  randomSellers: vi.fn(),
  category: vi.fn(),
  top: vi.fn(),
  destroyTyping: vi.fn(),
}));

vi.mock('src/store/store', () => ({
  useAppSelector: (select: (state: RootState) => unknown) =>
    select({ authUser: { username: 'Buyer' } } as RootState),
}));
vi.mock('src/features/seller/services/seller.service', () => ({
  useGetRandomSellersQuery: boundary.randomSellers,
}));
vi.mock('src/features/gigs/services/gigs.service', () => ({
  useGetGigsByCategoryQuery: boundary.category,
  useGetTopRatedGigsByCategoryQuery: boundary.top,
}));
vi.mock('src/shared/gigs/GigCardDisplayItem', () => ({
  default: ({ gig }: { gig: { title: string } }) => <article>{gig.title}</article>,
}));
vi.mock('typed.js', () => ({
  default: class {
    destroy = boundary.destroyTyping;
  },
}));
vi.mock('src/features/auth/components/Login', () => ({
  default: ({
    onClose,
    onToggle,
    onTogglePassword,
  }: {
    onClose: () => void;
    onToggle: () => void;
    onTogglePassword: () => void;
  }) => (
    <section aria-label="Login dialog">
      <button onClick={onClose}>Close login</button>
      <button onClick={onToggle}>Create account</button>
      <button onClick={onTogglePassword}>Reset password</button>
    </section>
  ),
}));
vi.mock('src/features/auth/components/Register', () => ({
  default: ({ onClose, onToggle }: { onClose: () => void; onToggle: () => void }) => (
    <section aria-label="Register dialog">
      <button onClick={onClose}>Close signup</button>
      <button onClick={onToggle}>Back to login</button>
    </section>
  ),
}));
vi.mock('src/features/auth/components/ForgotPassword', () => ({
  default: ({ onClose, onToggle }: { onClose: () => void; onToggle: () => void }) => (
    <section aria-label="Password dialog">
      <button onClick={onClose}>Close password</button>
      <button onClick={onToggle}>Back to login</button>
    </section>
  ),
}));

function Location() {
  const { pathname, search } = useLocation();
  return <output aria-label="Current page">{pathname + search}</output>;
}

function open(view: ReactElement) {
  return render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      {view}
      <Location />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  boundary.category.mockReturnValue({});
  boundary.top.mockReturnValue({});
  boundary.randomSellers.mockReturnValue({});
});

const gig = {
  ...emptyGigData,
  _id: 'gig-1',
  id: 'gig-1',
  sellerId: 'seller-1',
  title: 'React landing page',
  basicDescription: 'A responsive site',
  categories: 'Programming & Tech',
  ratingSum: 5,
  ratingsCount: 1,
  price: 95,
};

describe('public landing page', () => {
  it('renders the marketplace, allows category selection, and explains how it works', async () => {
    const { unmount } = open(<Index />);
    expect(await screen.findByRole('heading', { name: /Hire expert freelancers/ })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Browse Experts' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Contact Experts' })).toBeVisible();
    expect(screen.getByRole('heading', { name: /Explore Freelance Categories/ })).toBeVisible();
    const tab = () =>
      screen
        .getAllByText('Digital Marketing', { exact: true })
        .find((element) => element.tagName === 'LI')!;
    fireEvent.click(tab());
    expect(tab()).toHaveClass('text-black');
    expect(screen.getByText('Information not available at the moment.')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Programming & Tech' })).toHaveAttribute(
      'href',
      '/search/categories/programming-tech',
    );
    unmount();
    expect(boundary.destroyTyping).toHaveBeenCalledOnce();
  });

  it('trims and encodes a search before navigating from the landing page', async () => {
    open(<Index />);
    const search = await screen.findByRole('searchbox');
    fireEvent.change(search, { target: { value: '  React & Design ' } });
    fireEvent.submit(search.closest('form')!);
    expect(screen.getByLabelText('Current page')).toHaveTextContent(
      '/gigs/search?query=React+%26+Design',
    );
  });

  it('switches between sign-in, registration and password reset from the header', () => {
    open(<Header navClass="navbar" />);
    fireEvent.click(screen.getByText('Sign In'));
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(screen.getByRole('region', { name: 'Register dialog' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Back to login' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back to login' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close login' }));
    expect(screen.queryByRole('region', { name: 'Login dialog' })).toBeNull();
  });

  it('opens sign-up from the mobile navigation and remembers seller intent from the desktop link', () => {
    open(<Header navClass="navbar" />);
    fireEvent.click(screen.getByRole('button', { name: 'Open navigation menu' }));
    const mobileSignUp = screen.getAllByText('Sign Up')[0];
    fireEvent.click(mobileSignUp);
    fireEvent.click(screen.getByRole('button', { name: 'Close signup' }));
    fireEvent.click(screen.getByText('Become a Seller'));
    expect(localStorage.getItem('becomeASeller')).toBe('true');
    expect(screen.getByRole('region', { name: 'Register dialog' })).toBeVisible();
  });

  it('opens desktop signup and closes the password reset dialog', () => {
    open(<Header navClass="navbar" />);
    fireEvent.click(screen.getByText('Sign Up'));
    expect(screen.getByRole('region', { name: 'Register dialog' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Back to login' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));
    expect(screen.getByRole('region', { name: 'Password dialog' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Close password' }));
    expect(screen.queryByRole('region', { name: 'Password dialog' })).toBeNull();
  });
});

describe('signed-in home', () => {
  it('rotates the four responsive banners and clears the interval on unmount', () => {
    vi.useFakeTimers();
    const clear = vi.spyOn(window, 'clearInterval');
    const { unmount } = open(<Home />);
    const slider = screen.getByRole('region', { name: 'Featured services' });
    for (const title of [
      'Leading the Way to Excellence',
      'Turning Ideas into Impactful Content',
      'Turning Magic into Results',
      'Creating Futures, Delivering Now',
    ]) {
      expect(within(slider).getByRole('heading', { name: title })).toBeVisible();
      expect(slider.querySelector('picture source')).toHaveAttribute('media', '(max-width: 639px)');
      expect(slider.querySelector('picture img')?.getAttribute('srcset')).toMatch(/1280w.*2048w/);
      act(() => vi.advanceTimersByTime(4000));
    }
    expect(
      within(slider).getByRole('heading', { name: 'Leading the Way to Excellence' }),
    ).toBeVisible();
    unmount();
    expect(clear).toHaveBeenCalled();
  });

  it('renders personal recommendations and top-rated gigs from successful queries', () => {
    boundary.category.mockReturnValue({ isSuccess: true, data: { gigs: [gig] } });
    boundary.top.mockReturnValue({
      isSuccess: true,
      data: { gigs: [{ ...gig, title: 'Top React developer' }] },
    });
    boundary.randomSellers.mockReturnValue({
      isSuccess: true,
      data: {
        sellers: [{ username: 'Avi Rawat', _id: 'seller-1', oneliner: 'Builds React websites' }],
      },
    });
    open(<Home />);
    expect(boundary.category).toHaveBeenCalledWith('Buyer');
    expect(screen.getByRole('heading', { name: 'Top rated services in' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Because you viewed a gig on' })).toBeVisible();
    expect(screen.getByText('React landing page')).toBeVisible();
    expect(screen.getByText('Top React developer')).toBeVisible();
    expect(screen.getByText('Avi Rawat')).toBeVisible();
  });

  it('links guests from a public carousel card to the gig detail page', () => {
    open(<TopGigsView gigs={[gig]} width="w-72" type="index" />);
    expect(screen.getByRole('link', { name: 'A responsive site' })).toHaveAttribute(
      'href',
      '/gig/gig-1/react-landing-page',
    );
    expect(screen.getByText('From $95')).toBeVisible();
  });

  it('scrolls available carousel cards in both directions', () => {
    const items = [
      gig,
      { ...gig, id: 'gig-2', title: 'Design a portfolio' },
      { ...gig, id: 'gig-3', title: 'Improve performance' },
    ];
    const { container } = open(
      <TopGigsView gigs={items} title="Featured services" width="w-72" type="home" />,
    );
    const track = container.querySelector<HTMLElement>('.overflow-x-auto')!;
    Object.defineProperties(track, { scrollWidth: { value: 2200 }, clientWidth: { value: 600 } });
    const forward = track.querySelector('span.absolute.right-2')!;
    fireEvent.click(forward);
    expect(track.scrollLeft).toBe(1000);
    const back = track.querySelector('span.absolute.left-2')!;
    fireEvent.click(back);
    expect(track.scrollLeft).toBe(0);
  });
});
