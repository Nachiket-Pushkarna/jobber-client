import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { addAuthUser } from 'src/features/auth/reducers/auth.reducer';
import GigView from 'src/features/gigs/components/view/GigView';
import { jsonResponse, mockApi, renderIntegration } from './testHarness';

vi.mock('react-sticky-box', () => ({ default: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));

const gig = {
  _id: 'gig-99',
  id: 'gig-99',
  sellerId: 'seller-42',
  username: 'Avi Rawat',
  title: 'React Landing Page',
  basicTitle: 'Landing Page Starter',
  basicDescription: 'One responsive React landing page',
  description: 'A clean, responsive React landing page for your business.',
  coverImage: 'https://example.test/gig.jpg',
  profilePicture: 'https://example.test/avi.jpg',
  categories: 'Programming & Tech',
  price: 50,
  ratingsCount: 0,
  ratingSum: 0,
  ratingCategories: {},
  deliveryInDays: 2,
  expectedDelivery: '2 days',
  tags: ['React'],
  active: true
};

describe('gig discovery and checkout handoff integration', () => {
  it('loads gig, seller, similar gigs and reviews, then hands the selected package to checkout', async () => {
    const requests = mockApi(async (request) => {
      const path = new URL(request.url).pathname;
      if (path.endsWith('/gig/gig-99')) return jsonResponse({ gig });
      if (path.endsWith('/seller/id/seller-42')) {
        return jsonResponse({ seller: {
          _id: 'seller-42', username: 'Avi Rawat', country: 'India', createdAt: '2024-01-01',
          responseTime: 1, languages: [], ratingsCount: 0, profilePicture: gig.profilePicture, oneliner: 'React developer'
        } });
      }
      if (path.endsWith('/gig/similar/gig-99')) return jsonResponse({ gigs: [] });
      if (path.endsWith('/review/gig/gig-99')) return jsonResponse({ reviews: [] });
      return jsonResponse({ message: `Unexpected request: ${path}` }, 404);
    });
    const { store } = renderIntegration(
      <>
        <Routes>
          <Route path="/gig/:username/:title/:sellerId/:gigId/view" element={<GigView />} />
          <Route path="/gig/checkout/:gigId" element={<h1>Checkout handoff</h1>} />
        </Routes>
        <CheckoutLocation />
      </>,
      { route: '/gig/avi-rawat/react-landing-page/seller-42/gig-99/view' }
    );
    store.dispatch(addAuthUser({ authInfo: {
      id: 42, username: 'Buyer', email: 'buyer@example.test', emailVerified: 1,
      profilePicture: 'https://example.test/buyer.jpg', country: 'India'
    } }));

    expect(await screen.findByRole('heading', { name: 'React Landing Page' })).toBeVisible();
    expect(screen.getByText('About The Seller')).toBeVisible();
    expect(await screen.findByText('No reviews yet.')).toBeVisible();
    expect(requests).toHaveLength(4);

    await userEvent.setup().click(screen.getByRole('button', { name: /Continue/ }));

    expect(screen.getByRole('heading', { name: 'Checkout handoff' })).toBeVisible();
    const handoff = JSON.parse(screen.getByTestId('checkout-offer').textContent ?? '{}');
    expect(handoff).toMatchObject({ pathname: '/gig/checkout/gig-99', state: gig, offer: {
      gigTitle: 'React Landing Page', price: 50, deliveryInDays: 2, accepted: false, cancelled: false
    } });
  });
});

function CheckoutLocation() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  return <output data-testid="checkout-offer">{JSON.stringify({
    pathname: location.pathname,
    state: location.state,
    offer: JSON.parse(params.get('offer') ?? '{}')
  })}</output>;
}
