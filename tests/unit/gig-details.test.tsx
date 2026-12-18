import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import GigView from 'src/features/gigs/components/view/GigView';
import { emptyGigData, emptySellerData } from 'src/shared/utils/static-data';
import type { RootState } from 'src/store/store';
import type { ReactNode } from 'react';

const boundary = vi.hoisted(() => ({
  state: {} as RootState,
  gig: vi.fn(),
  seller: vi.fn(),
  related: vi.fn(),
}));
vi.mock('src/store/store', () => ({
  useAppSelector: (select: (state: RootState) => unknown) => select(boundary.state),
}));
vi.mock('src/features/gigs/services/gigs.service', () => ({
  useGetGigByIdQuery: boundary.gig,
  useGetMoreGigsLikeThisQuery: boundary.related,
}));
vi.mock('src/features/seller/services/seller.service', () => ({
  useGetSellerByIdQuery: boundary.seller,
}));
vi.mock('src/features/order/services/review.service', () => ({
  useGetReviewsByGigIdQuery: () => ({ isSuccess: false }),
}));
vi.mock('react-sticky-box', () => ({
  default: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock('src/shared/gigs/GigCardDisplayItem', () => ({
  default: ({ gig }: { gig: { title: string } }) => <article>{gig.title}</article>,
}));
vi.mock('src/shared/page-loader/CircularPageLoader', () => ({
  default: () => <div role="status">Loading gig</div>,
}));
vi.mock('src/features/chat/components/chatbox/ChatBox', () => ({
  default: ({ seller, onClose }: { seller: { username: string }; onClose: () => void }) => (
    <section aria-label="Quick chat">
      <p>Chat with {seller.username}</p>
      <button onClick={onClose}>Close chat</button>
    </section>
  ),
}));

const gig = {
  ...emptyGigData,
  id: 'gig-1',
  _id: 'gig-1',
  sellerId: 'seller-1',
  username: 'Avi',
  title: 'Build a responsive website',
  basicTitle: 'Website Starter',
  basicDescription: 'One page with accessible navigation',
  description: 'Builds projects in React',
  price: 95,
  ratingSum: 10,
  ratingsCount: 2,
  expectedDelivery: '2 Days Delivery',
  categories: 'Programming & Tech',
  tags: ['React UI'],
  subCategories: ['Web Design', 'Development'],
};

beforeEach(() => {
  vi.resetAllMocks();
  boundary.state = {
    authUser: { username: 'Buyer', emailVerified: 1 },
    buyer: { _id: 'buyer-1', username: 'Buyer' },
  } as RootState;
  boundary.gig.mockReturnValue({ isSuccess: true, data: { gig } });
  boundary.seller.mockReturnValue({
    isSuccess: true,
    data: {
      seller: {
        ...emptySellerData,
        _id: 'seller-1',
        username: 'Avi',
        country: 'India',
        createdAt: '2023-10-01',
        responseTime: 2,
        languages: [
          { language: 'English', level: 'Fluent' },
          { language: 'Hindi', level: 'Native' },
        ],
      },
    },
  });
  boundary.related.mockReturnValue({
    isSuccess: true,
    data: { gigs: [{ ...gig, title: 'Build a design system' }] },
  });
});

function CheckoutDestination() {
  const { pathname, search, state } = useLocation();
  const offer = JSON.parse(new URLSearchParams(search).get('offer') ?? 'null');
  return (
    <output aria-label="Checkout destination">
      {JSON.stringify({ pathname, offer, title: state?.title })}
    </output>
  );
}

function open() {
  return render(
    <MemoryRouter
      initialEntries={['/gig/avi/website/seller-1/gig-1/view']}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <Routes>
        <Route path="/gig/:username/:title/:sellerId/:gigId/view" element={<GigView />} />
        <Route path="/gig/checkout/:gigId" element={<CheckoutDestination />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('gig detail page', () => {
  it('passes IDs to the three queries and renders the package, reviews summary, recommendations and related tags', () => {
    open();
    for (const [query, id] of [
      [boundary.gig, 'gig-1'],
      [boundary.seller, 'seller-1'],
      [boundary.related, 'gig-1'],
    ] as const) {
      expect(query).toHaveBeenCalledWith(id);
    }
    expect(screen.getByRole('heading', { name: 'Build a responsive website' })).toBeVisible();
    expect(screen.getByText('Builds projects in React')).toBeVisible();
    expect(screen.getByText('Website Starter')).toBeVisible();
    expect(screen.getByText('Build a design system')).toBeVisible();
    expect(screen.getByRole('link', { name: 'React UI' })).toHaveAttribute(
      'href',
      '/search/gigs?query=react-ui',
    );
    expect(screen.getByText('2 hours')).toBeVisible();
  });

  it('shows the page loader while all initial queries are pending', () => {
    boundary.gig.mockReturnValue({ isLoading: true });
    boundary.seller.mockReturnValue({ isLoading: true });
    boundary.related.mockReturnValue({ isLoading: true });
    open();
    expect(screen.getByRole('status')).toHaveTextContent('Loading gig');
    expect(screen.queryByRole('main')).toBeNull();
  });

  it('opens checkout with the selected gig and the purchase offer', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(JSON.parse(screen.getByLabelText('Checkout destination').textContent!)).toMatchObject({
      pathname: '/gig/checkout/gig-1',
      offer: { price: 95, deliveryInDays: 2 },
      title: gig.title,
    });
  });

  it('opens and closes quick chat for a verified buyer', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Contact Me' }));
    expect(screen.getByText('Chat with Avi')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Close chat' }));
    expect(screen.queryByRole('region', { name: 'Quick chat' })).toBeNull();
  });

  it('prompts an unverified buyer to verify before opening chat', () => {
    boundary.state.authUser = { ...boundary.state.authUser, emailVerified: 0 };
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Contact Me' }));
    expect(screen.getByText('Email Verification Notice')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(screen.queryByText('Email Verification Notice')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Quick chat' })).toBeNull();
  });

  it('blocks checkout for an unverified buyer and dismisses the verification prompt', () => {
    boundary.state.authUser = { ...boundary.state.authUser, emailVerified: 0 };
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByText('Email Verification Notice')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(screen.queryByText('Email Verification Notice')).toBeNull();
    expect(screen.queryByLabelText('Checkout destination')).toBeNull();
  });

  it('disables buying and contacting the seller on the owner’s own gig', () => {
    boundary.state.authUser = { ...boundary.state.authUser, username: 'Avi' };
    open();
    expect(screen.getByRole('button', { name: 'Contact Me' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
  });
});
