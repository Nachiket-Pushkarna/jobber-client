import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { MemoryRouter, Route, Routes, useLocation, useSearchParams } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import TagsInput from 'src/features/gigs/components/TagsInput';
import BudgetDropdown from 'src/features/gigs/components/gigs/components/BudgetDropdown';
import GigViewReviews from 'src/features/gigs/components/view/components/GigViewLeft/GigViewReviews';
import GigPackage from 'src/features/gigs/components/view/components/GigViewRight/GigPackage';
import { GigContext } from 'src/features/gigs/context/GigContext';
import type { ICreateGig, ISellerGig } from 'src/features/gigs/interfaces/gig.interface';
import { toLocalGig } from 'src/features/gigs/utils/gig.utils';
import ProfileTabs from 'src/features/seller/components/profile/components/ProfileTabs';
import { emptyGigData, emptySellerData } from 'src/shared/utils/static-data';

const boundary = vi.hoisted(() => ({
  account: { username: 'Buyer', emailVerified: true },
  reviewQuery: vi.fn()
}));

vi.mock('src/store/store', () => ({
  useAppSelector: (selector: (state: unknown) => unknown) => selector({ authUser: boundary.account })
}));
vi.mock('src/features/order/services/review.service', () => ({
  useGetReviewsByGigIdQuery: (...args: unknown[]) => boundary.reviewQuery(...args)
}));

const gig: ISellerGig = {
  id: 'gig-1', title: 'React site', basicTitle: 'Starter', basicDescription: 'Responsive site',
  price: 50, username: 'Seller', expectedDelivery: '2 Days Delivery', description: 'A responsive website',
  coverImage: 'cover.png', categories: 'Programming & Tech', subCategories: ['Web development'], tags: ['React']
};
const routerOptions = { v7_startTransition: true, v7_relativeSplatPath: true };
const TestCheckout = () => {
  const [search] = useSearchParams();
  const offer = JSON.parse(search.get('offer') ?? '{}');
  return <h1>{offer.gigTitle} for {offer.price} in {offer.deliveryInDays} days</h1>;
};
const renderPackage = () => render(
  <MemoryRouter future={routerOptions}>
    <Routes>
      <Route path="/" element={<GigContext.Provider value={{ gig, seller: emptySellerData }}><GigPackage /></GigContext.Provider>} />
      <Route path="/gig/checkout/:gigId" element={<TestCheckout />} />
    </Routes>
  </MemoryRouter>
);

const TestTagEditor = ({ initial }: { initial: string[] }) => {
  const [value, setValue] = useState('');
  const [tags, setTags] = useState(initial);
  const [gigInfo, setGigInfo] = useState<ICreateGig>({
    title: 'React site', categories: 'Programming & Tech', description: 'Responsive site', subCategories: [],
    tags: initial, price: 50, coverImage: 'cover.png', expectedDelivery: '2 Days Delivery',
    basicDescription: 'Responsive site', basicTitle: 'Starter'
  });
  return (
    <>
      <TagsInput title="Tags" placeholder="Add tag" gigInfo={gigInfo} itemName="tags" itemInput={value}
        tags={tags} inputErrorMessage={false} counterText="tags left" setItem={setTags} setItemInput={setValue} setGigInfo={setGigInfo} />
      <output aria-label="Saved tags">{gigInfo.tags.join(', ')}</output>
    </>
  );
};

beforeEach(() => {
  boundary.account = { username: 'Buyer', emailVerified: true };
  boundary.reviewQuery.mockReset().mockReturnValue({});
});

describe('catalog and seller profile components', () => {
  it('normalizes IDs returned for gig cards and pagination', () => {
    const objectId = { toString: () => '507f1f77bcf86cd799439011' } as NonNullable<typeof emptyGigData._id>;
    const source = { ...emptyGigData, _id: objectId, sellerId: objectId, id: 'gig-1', sortId: 4 };
    expect(toLocalGig(source)).toMatchObject({
      _id: '507f1f77bcf86cd799439011', sellerId: '507f1f77bcf86cd799439011', id: 'gig-1', sortId: 4
    });
    expect(source._id).toBe(objectId);
    expect(toLocalGig({ ...source, sellerId: undefined }).sellerId).toBeUndefined();
  });
  it('disables Continue when the current seller owns the gig', () => {
    boundary.account.username = 'Seller';
    renderPackage();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
  });

  it('asks for email verification before continuing from the gig', () => {
    boundary.account.emailVerified = false;
    renderPackage();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByText('Please verify your email before you continue.')).toBeVisible();
  });

  it('carries price, title and delivery time into checkout for a verified buyer', async () => {
    renderPackage();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('heading', { name: 'React site for 50 in 2 days' })).toBeVisible();
  });

  it('keeps the search term while applying and clearing a budget filter', () => {
    const SearchParams = () => <output aria-label="Search URL">{useLocation().search}</output>;
    render(
      <MemoryRouter initialEntries={['/?query=react']} future={routerOptions}>
        <BudgetDropdown />
        <SearchParams />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Budget' }));
    fireEvent.change(screen.getByLabelText('MIN.'), { target: { value: '5' } });
    fireEvent.change(screen.getByLabelText('MAX.'), { target: { value: '50' } });
    fireEvent.click(screen.getByText('Apply'));
    expect(screen.getByLabelText('Search URL')).toHaveTextContent('?query=react&minPrice=5&maxPrice=50');
    fireEvent.click(screen.getByRole('button', { name: '$5 - $50' }));
    expect(screen.getByLabelText('Search URL')).toHaveTextContent('?query=react');
    expect(screen.getByLabelText('Search URL')).not.toHaveTextContent('minPrice');
  });

  it('adds, deduplicates, and removes gig tags in the saved form state', async () => {
    const browser = userEvent.setup();
    render(<TestTagEditor initial={['React']} />);
    const field = screen.getByPlaceholderText('Add tag');
    await browser.type(field, 'Vite,');
    expect(screen.getByLabelText('Saved tags')).toHaveTextContent('React, Vite');
    await browser.type(field, 'React,');
    expect(screen.getByLabelText('Saved tags')).toHaveTextContent(/^React, Vite$/);
    await browser.click(screen.getByText('Vite', { selector: 'div' }));
    expect(screen.getByLabelText('Saved tags')).toHaveTextContent(/^React$/);
  });

  it('enforces the ten-tag cap', async () => {
    const tags = Array.from({ length: 10 }, (_, i) => 'Tag ' + i);
    render(<TestTagEditor initial={tags} />);
    await userEvent.setup().type(screen.getByPlaceholderText('Add tag'), 'Extra,');
    expect(screen.getByText('0 tags left')).toBeVisible();
    expect(screen.getByLabelText('Saved tags')).not.toHaveTextContent('Extra');
  });

  it('renders supplied gig reviews without requesting them again', () => {
    const review = {
      reviewerUsername: 'Buyer', reviewerImage: 'buyer.png', country: 'India', rating: 5,
      review: 'Great communication', createdAt: '2026-12-04T00:00:00Z'
    } as NonNullable<React.ComponentProps<typeof GigViewReviews>['reviews']>[number];
    render(
      <MemoryRouter initialEntries={['/gig/gig-1']} future={routerOptions}>
        <Routes>
          <Route path="/gig/:gigId" element={<GigViewReviews showRatings={false} reviews={[review]} hasFetchedReviews />} />
        </Routes>
      </MemoryRouter>
    );
    expect(boundary.reviewQuery).toHaveBeenCalledWith('gig-1', { skip: true });
    expect(screen.getByText('Great communication')).toBeVisible();
  });

  it('selects the reviews tab on the seller profile', () => {
    const setType = vi.fn();
    render(<ProfileTabs type="Overview" setType={setType} />);
    fireEvent.click(screen.getByText('Ratings & Reviews'));
    expect(setType).toHaveBeenCalledWith('Ratings & Reviews');
  });
});
