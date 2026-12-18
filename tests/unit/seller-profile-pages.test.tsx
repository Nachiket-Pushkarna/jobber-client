import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import CurrentSellerProfile from 'src/features/seller/components/profile/CurrentSellerProfile';
import SellerProfile from 'src/features/seller/components/profile/SellerProfile';
import type { ISellerDocument } from 'src/features/seller/interfaces/seller.interface';
import type { RootState } from 'src/store/store';

const boundary = vi.hoisted(() => ({
  state: {} as RootState,
  seller: vi.fn(),
  gigs: vi.fn(),
  reviews: vi.fn(),
  update: vi.fn(),
  unwrap: vi.fn(),
  dispatch: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));

vi.mock('src/store/store', () => ({
  useAppSelector: (select: (state: RootState) => unknown) => select(boundary.state),
  useAppDispatch: () => boundary.dispatch,
}));
vi.mock('src/features/seller/services/seller.service', () => ({
  useGetSellerByIdQuery: boundary.seller,
  useUpdateSellerMutation: () => [boundary.update, { isLoading: false }],
}));
vi.mock('src/features/gigs/services/gigs.service', () => ({
  useGetGigsBySellerIdQuery: boundary.gigs,
}));
vi.mock('src/features/order/services/review.service', () => ({
  useGetReviewsBySellerIdQuery: boundary.reviews,
  useGetReviewsByGigIdQuery: () => ({}),
}));
vi.mock('src/shared/gigs/GigCardDisplayItem', () => ({
  default: ({ gig, showEditIcon }: { gig: { title: string }; showEditIcon: boolean }) => (
    <article>
      {gig.title}
      {showEditIcon && ' (editable)'}
    </article>
  ),
}));
vi.mock('src/shared/page-loader/CircularPageLoader', () => ({
  default: () => <div role="status">Loading seller</div>,
}));
vi.mock('src/shared/utils/utils.service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('src/shared/utils/utils.service')>()),
  showSuccessToast: boundary.success,
  showErrorToast: boundary.error,
}));

const profile: ISellerDocument = {
  _id: 'seller-1',
  fullName: 'Avi Rawat',
  username: 'Avi',
  description: 'Builds accessible websites',
  country: 'India',
  oneliner: 'Frontend specialist',
  responseTime: 1,
  ratingSum: 9,
  ratingsCount: 2,
  completedJobs: 6,
  ongoingJobs: 1,
  createdAt: '2023-01-01',
  skills: ['React'],
  languages: [{ _id: 'l-1', language: 'English', level: 'Fluent' }],
  experience: [
    {
      _id: 'x-1',
      title: 'Developer',
      company: 'Acme',
      startDate: '2020',
      endDate: '2023',
      description: 'Made websites',
      currentlyWorkingHere: false,
    },
  ],
  education: [
    {
      _id: 'e-1',
      university: 'Design College',
      title: 'B.A.',
      country: 'India',
      major: 'Design',
      year: '2023',
    },
  ],
  certificates: [{ _id: 'c-1', name: 'Cloud Basics', from: 'Acme', year: '2023' }],
  socialLinks: ['https://example.com/portfolio'],
};

beforeEach(() => {
  vi.resetAllMocks();
  boundary.state = { seller: profile } as RootState;
  boundary.seller.mockReturnValue({ data: { seller: profile }, isSuccess: true });
  boundary.gigs.mockReturnValue({
    data: { gigs: [{ id: 'gig-1', title: 'Build a landing page' }] },
    isSuccess: true,
  });
  boundary.reviews.mockReturnValue({ currentData: { reviews: [] } });
  boundary.update.mockReturnValue({ unwrap: boundary.unwrap });
  boundary.unwrap.mockResolvedValue({
    seller: { ...profile, description: 'Builds inclusive websites' },
  });
});

function open(edit = false) {
  return render(
    <MemoryRouter
      initialEntries={['/seller/seller-1']}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <Routes>
        <Route
          path="/seller/:sellerId"
          element={edit ? <CurrentSellerProfile /> : <SellerProfile />}
        />
      </Routes>
    </MemoryRouter>,
  );
}

function tab(name: string) {
  const control = screen
    .getAllByText(name, { exact: true })
    .find((element) => element.closest('li'));
  expect(control).toBeDefined();
  fireEvent.click(control!);
}

function button(name: string) {
  return screen.getByRole('button', { name });
}

describe('public seller profile', () => {
  it('shows overview details and omits editing controls for visitors', () => {
    open();
    for (const value of [
      'Avi Rawat',
      'Frontend specialist',
      'Builds accessible websites',
      'English',
      'React',
      'Cloud Basics',
    ]) {
      expect(screen.getByText(value, { exact: false })).toBeVisible();
    }
    expect(screen.queryByText('Edit Description')).toBeNull();
    expect(screen.queryByText('Add New', { exact: true })).toBeNull();
    expect(screen.getByText('Completed Orders').parentElement).toHaveTextContent('6');
    expect(boundary.seller).toHaveBeenCalledWith('seller-1');
  });

  it('shows a loader while the seller profile is being fetched', () => {
    boundary.seller.mockReturnValue({ isLoading: true });
    open();
    expect(screen.getByRole('status')).toHaveTextContent('Loading seller');
  });

  it.each([
    ['results', undefined, 'Build a landing page'],
    ['loading', { isLoading: true }, 'Loading active gigs...'],
    ['error', { isError: true }, "Could not load this seller's active gigs. Please try again."],
    ['empty', {}, 'This seller has no active gigs yet.'],
  ])('shows the active gig tab’s %s state', (_state, query, text) => {
    if (query) boundary.gigs.mockReturnValue(query);
    open();
    tab('Active Gigs');
    expect(screen.getByText(text)).toBeVisible();
  });

  it.each([
    [{ isLoading: true }, 'Loading reviews…'],
    [{ isError: true }, 'Could not load seller reviews.'],
    [{ currentData: { reviews: [] } }, 'No reviews yet.'],
    [
      {
        currentData: {
          reviews: [
            {
              id: 1,
              review: 'A pleasure to work with',
              rating: 5,
              createdAt: '2026-01-01',
              reviewerUsername: 'Buyer',
            },
          ],
        },
      },
      'A pleasure to work with',
    ],
  ])('shows the matching review state for %j', (query, message) => {
    boundary.reviews.mockReturnValue(query);
    open();
    tab('Ratings & Reviews');
    expect(screen.getByText(message)).toBeVisible();
    expect(boundary.reviews).toHaveBeenCalledWith('seller-1', { skip: false });
  });
});

describe('seller profile editing', () => {
  it.each([
    ['LANGUAGE SKILLS', 'Language'],
    ['EXPERIENCE', 'Title (E.g: CEO)'],
    ['EDUCATION', 'University/College Name'],
    ['SKILLS', 'Skill E.g: Front End Developer'],
    ['CERTIFICATIONS', 'Certificate or Award'],
    ['SOCIAL LINKS', 'Social media link'],
  ])('opens and cancels the %s entry form', (heading, placeholder) => {
    open(true);
    const section = screen.getByRole('heading', { name: heading }).parentElement!;
    fireEvent.click(within(section).getByText('Add New'));
    expect(screen.getByPlaceholderText(placeholder)).toBeVisible();
    fireEvent.click(button('Cancel'));
    expect(screen.queryByPlaceholderText(placeholder)).toBeNull();
  });

  it.each([
    ['LANGUAGE SKILLS', 'Language', 'English'],
    ['EXPERIENCE', 'Title (E.g: CEO)', 'Developer'],
    ['EDUCATION', 'University/College Name', 'Design College'],
    ['CERTIFICATIONS', 'Certificate or Award', 'Cloud Basics'],
    ['SOCIAL LINKS', 'Social media link', 'https://example.com/portfolio'],
  ])('opens the selected %s record for editing', (heading, placeholder, existingValue) => {
    open(true);
    const region = screen.getByRole('heading', { name: heading }).parentElement!.parentElement!;
    const editIcon = region.querySelector('svg');
    expect(editIcon).not.toBeNull();
    fireEvent.click(editIcon!);
    expect(screen.getByPlaceholderText(placeholder)).toHaveValue(existingValue);
    fireEvent.click(button('Cancel'));
    expect(screen.queryByPlaceholderText(placeholder)).toBeNull();
  });

  it('edits a selected skill from its hover controls', () => {
    open(true);
    const skill = screen.getByText('React', { exact: true });
    fireEvent.mouseEnter(skill);
    fireEvent.mouseLeave(screen.getByText('React', { exact: true }));
    expect(
      screen.getByText('React', { exact: true }).parentElement!.querySelector('svg'),
    ).toBeNull();
    fireEvent.mouseEnter(screen.getByText('React', { exact: true }));
    const icon = screen.getByText('React', { exact: true }).parentElement!.querySelector('svg');
    expect(icon).not.toBeNull();
    fireEvent.click(icon!);
    expect(screen.getByPlaceholderText('Skill E.g: Front End Developer')).toHaveValue('React');
    fireEvent.change(screen.getByPlaceholderText('Skill E.g: Front End Developer'), {
      target: { value: 'TypeScript' },
    });
    fireEvent.click(button('Update'));
    expect(screen.getByText('TypeScript')).toBeVisible();
  });

  it('switches profile tabs from the compact dropdown', () => {
    open();
    fireEvent.click(button('Overview'));
    const option = screen
      .getAllByText('Active Gigs', { exact: true })
      .find((node) => node.parentElement?.tagName === 'LI');
    expect(option).toBeDefined();
    fireEvent.click(option!);
    expect(screen.getByText('Build a landing page')).toBeVisible();
    tab('Overview');
    expect(screen.getByText('Builds accessible websites')).toBeVisible();
  });

  it.each([false, true])(
    'saves a draft description at the page level (request fails = %s)',
    async (fails) => {
      if (fails) boundary.unwrap.mockResolvedValue({});
      open(true);
      fireEvent.click(screen.getByText('Edit Description'));
      const description = screen.getByPlaceholderText('Write description...');
      fireEvent.change(description, { target: { value: '' } });
      expect(button('Update')).toBeDisabled();
      fireEvent.change(description, { target: { value: 'Builds inclusive websites' } });
      fireEvent.click(button('Update'));
      expect(screen.getByText('Builds inclusive websites')).toBeVisible();
      expect(boundary.update).not.toHaveBeenCalled();
      fireEvent.click(button('Update'));
      await waitFor(() =>
        expect(fails ? boundary.error : boundary.success).toHaveBeenCalledWith(
          fails ? 'Error updating profile.' : 'Seller profile updated successfully.',
        ),
      );
      expect(boundary.update).toHaveBeenCalledWith({
        sellerId: 'seller-1',
        seller: expect.objectContaining({ description: 'Builds inclusive websites' }),
      });
    },
  );

  it('updates the name in the draft and restores it when discarding page changes', () => {
    open(true);
    fireEvent.click(screen.getByText('Avi Rawat').querySelector('svg')!);
    fireEvent.change(screen.getByPlaceholderText('Fullname'), {
      target: { value: 'Avi Developer' },
    });
    fireEvent.click(button('Update'));
    expect(screen.getByText('Avi Developer')).toBeVisible();
    fireEvent.click(button('Cancel'));
    expect(screen.getByText('Avi Rawat')).toBeVisible();
    expect(boundary.update).not.toHaveBeenCalled();
  });

  it('closes the inline name editor without saving a changed name', () => {
    open(true);
    fireEvent.click(screen.getByText('Avi Rawat').querySelector('svg')!);
    fireEvent.change(screen.getByPlaceholderText('Fullname'), {
      target: { value: 'Avi Developer' },
    });
    fireEvent.click(button('Cancel'));
    expect(screen.getByText('Avi Rawat')).toBeVisible();
    expect(screen.queryByPlaceholderText('Fullname')).toBeNull();
    expect(boundary.update).not.toHaveBeenCalled();
  });

  it('cancels a tagline draft and enables gig editing from the Active Gigs tab', () => {
    open(true);
    fireEvent.click(screen.getByText('Frontend specialist').querySelector('svg')!);
    fireEvent.change(screen.getByPlaceholderText('Oneliner'), { target: { value: 'New tagline' } });
    fireEvent.click(button('Cancel'));
    expect(screen.getByText('Frontend specialist')).toBeVisible();
    expect(screen.queryByText('New tagline')).toBeNull();
    tab('Active Gigs');
    expect(screen.getByText('Build a landing page (editable)')).toBeVisible();
  });

  it('applies a tagline draft before submitting the profile', () => {
    open(true);
    fireEvent.click(screen.getByText('Frontend specialist').querySelector('svg')!);
    fireEvent.change(screen.getByPlaceholderText('Oneliner'), {
      target: { value: 'Design systems specialist' },
    });
    fireEvent.click(button('Update'));
    expect(screen.getByText('Design systems specialist')).toBeVisible();
    expect(button('Update')).toBeVisible();
    expect(boundary.update).not.toHaveBeenCalled();
  });

  it('discards a description edit that has not been applied to the profile', () => {
    open(true);
    fireEvent.click(screen.getByText('Edit Description'));
    fireEvent.change(screen.getByPlaceholderText('Write description...'), {
      target: { value: 'A temporary description' },
    });
    fireEvent.click(button('Cancel'));
    expect(screen.getByText('Builds accessible websites')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Update' })).toBeNull();
    expect(boundary.update).not.toHaveBeenCalled();
  });
});
