import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import DeliveryTimeDropdown from 'src/features/gigs/components/gigs/components/DeliveryTimeDropdown';
import BudgetDropdown from 'src/features/gigs/components/gigs/components/BudgetDropdown';
import Gigs from 'src/features/gigs/components/gigs/Gigs';
import type { ISellerGig } from 'src/features/gigs/interfaces/gig.interface';
import GigCardDisplayItem from 'src/shared/gigs/GigCardDisplayItem';
import GigCardItem from 'src/shared/gigs/GigCardItem';
import GigPaginate from 'src/shared/gigs/GigPaginate';
import type { RootState } from 'src/store/store';
import type { ReactElement } from 'react';

const boundary = vi.hoisted(() => ({
  state: {} as RootState,
  dispatch: vi.fn(),
  active: vi.fn(),
  delete: vi.fn(),
  activeResult: vi.fn(),
  deleteResult: vi.fn(),
  error: vi.fn(),
  success: vi.fn(),
  setup: vi.fn(),
  emit: vi.fn(),
  on: vi.fn(),
  search: vi.fn(),
}));

vi.mock('src/features/gigs/services/gigs.service', () => ({
  useUpdateActiveGigMutation: () => [boundary.active],
  useDeleteGigMutation: () => [boundary.delete],
}));
vi.mock('src/features/gigs/services/search.service', () => ({
  useSearchGigsQuery: boundary.search,
}));
vi.mock('src/store/store', () => ({
  useAppDispatch: () => boundary.dispatch,
  useAppSelector: (select: (state: RootState) => unknown) => select(boundary.state),
}));
vi.mock('src/sockets/socket.service', () => ({
  socket: { emit: boundary.emit, on: boundary.on },
  socketService: { setupSocketConnection: boundary.setup },
}));
vi.mock('src/shared/page-loader/CircularPageLoader', () => ({
  default: () => <div role="status">Loading gigs</div>,
}));
vi.mock('src/shared/utils/utils.service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('src/shared/utils/utils.service')>()),
  showErrorToast: boundary.error,
  showSuccessToast: boundary.success,
}));

const gig: ISellerGig = {
  id: 'gig-1',
  _id: 'gig-1',
  sellerId: 'seller-1',
  username: 'Avi Rawat',
  active: true,
  title: 'Build a website',
  basicTitle: 'Starter',
  basicDescription: 'A responsive landing page',
  description: 'React development',
  price: 50,
  expectedDelivery: '2 Days Delivery',
  categories: 'Programming & Tech',
  coverImage: 'cover.png',
  subCategories: ['Web'],
  tags: ['react'],
  ratingsCount: 2,
  ratingSum: 9,
  sortId: 20,
};

function Location() {
  const location = useLocation();
  return (
    <output aria-label="Gig route">
      {location.pathname.replaceAll(' ', '%20') + location.search}
    </output>
  );
}

function open(component: ReactElement, path = '/search/gigs?query=website') {
  return render(
    <MemoryRouter
      initialEntries={[path]}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <Routes>
        <Route path="/categories/:category" element={component} />
        <Route path="*" element={component} />
      </Routes>
      <Location />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  boundary.state = { authUser: { username: 'Buyer' }, seller: {} } as RootState;
  boundary.active.mockReturnValue({ unwrap: boundary.activeResult });
  boundary.delete.mockReturnValue({ unwrap: boundary.deleteResult });
  boundary.activeResult.mockResolvedValue({});
  boundary.deleteResult.mockResolvedValue({});
  boundary.search.mockReturnValue({ isSuccess: true, data: { gigs: [gig], total: 15 } });
});

function menu(container: HTMLElement) {
  fireEvent.click(container.querySelector('strong')!.parentElement!.querySelector('svg')!);
}

describe('seller gig controls', () => {
  it.each([
    [true, 'Pause'],
    [false, 'Activate'],
  ] as const)('applies the opposite of the current active status', async (active, action) => {
    const { container } = open(<GigCardItem gig={{ ...gig, active }} />);
    menu(container);
    fireEvent.click(screen.getByText(action));
    await waitFor(() =>
      expect(boundary.success).toHaveBeenCalledWith('Gig status updated successfully.'),
    );
    expect(boundary.active).toHaveBeenCalledWith({ gigId: 'gig-1', active: !active });
    expect(screen.queryByText(action)).toBeNull();
  });

  it('keeps the gig menu available for retry after an update fails', async () => {
    boundary.activeResult.mockRejectedValue(new Error('Network error'));
    const { container } = open(<GigCardItem gig={gig} />);
    menu(container);
    fireEvent.click(screen.getByText('Pause'));
    await waitFor(() => expect(boundary.error).toHaveBeenCalledWith('Error setting gig status.'));
    expect(screen.getByText('Pause')).toBeVisible();
    fireEvent.click(screen.getByText('X'));
    expect(screen.queryByText('Pause')).toBeNull();
  });

  it.each([false, true])(
    'asks before deleting and handles the mutation result (failure = %s)',
    async (fails) => {
      if (fails) boundary.deleteResult.mockRejectedValue(new Error('Network error'));
      const { container } = open(<GigCardItem gig={gig} />);
      menu(container);
      fireEvent.click(screen.getByText('Delete'));
      expect(screen.getByText('Delete this Gig')).toBeVisible();
      expect(boundary.delete).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
      await waitFor(() =>
        expect(fails ? boundary.error : boundary.success).toHaveBeenCalledWith(
          fails ? 'Error deleting gig.' : 'Gig deleted successfully.',
        ),
      );
      expect(boundary.delete).toHaveBeenCalledWith({ gigId: 'gig-1', sellerId: 'seller-1' });
    },
  );

  it('takes the seller from the card menu to the gig editor', () => {
    const { container } = open(<GigCardItem gig={gig} />);
    menu(container);
    fireEvent.click(screen.getByText('Edit'));
    expect(screen.getByLabelText('Gig route')).toHaveTextContent('/manage_gigs/edit/gig-1');
    expect(boundary.dispatch).toHaveBeenCalledWith(expect.objectContaining({ payload: 'home' }));
  });

  it.each(['Gig cover image', 'A responsive landing page'])(
    'dismisses deletion and opens the gig via %s',
    (link) => {
      const { container } = open(<GigCardItem gig={gig} />);
      menu(container);
      fireEvent.click(screen.getByText('Delete'));
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(screen.queryByText('Delete this Gig')).toBeNull();
      expect(boundary.delete).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('link', { name: link }));
      expect(screen.getByLabelText('Gig route')).toHaveTextContent(
        '/gig/avi%20rawat/build-a-website/seller-1/gig-1/view',
      );
    },
  );
});

describe('buyer-facing gigs', () => {
  it('links to the public seller profile and records category interest on selection', () => {
    open(<GigCardDisplayItem gig={gig} linkTarget showEditIcon={false} />);
    expect(screen.getByRole('link', { name: 'Avi Rawat' })).toHaveAttribute(
      'href',
      '/seller_profile/avi rawat/seller-1/view',
    );
    fireEvent.click(screen.getByRole('link', { name: 'Gig cover image' }));
    fireEvent.click(screen.getByRole('link', { name: 'A responsive landing page' }));
    expect(screen.getByLabelText('Gig route')).toHaveTextContent('/gig/avi%20rawat/');
    expect(boundary.emit).toHaveBeenCalledWith(
      'category',
      expect.stringMatching(/programming\s+tech/i),
      'Buyer',
    );
    expect(screen.getByText('(4.5)')).toBeVisible();
  });

  it('directs the owner to edit their own profile and updates the presence badge from socket data', () => {
    boundary.state.seller = { ...boundary.state.seller, username: 'Avi Rawat' };
    const { rerender } = render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <GigCardDisplayItem gig={gig} linkTarget showEditIcon />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Avi Rawat' }).getAttribute('href')).toMatch(/\/edit$/);
    const handler = boundary.on.mock.calls.find(([event]) => event === 'online')?.[1];
    expect(handler).toBeTypeOf('function');
    act(() => handler(['Avi Rawat']));
    rerender(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <GigCardDisplayItem gig={gig} linkTarget={false} showEditIcon />
      </MemoryRouter>,
    );
    expect(screen.queryByRole('link', { name: 'Avi Rawat' })).toBeNull();
    expect(document.querySelector('.bg-green-400')).not.toBeNull();
  });

  it('allows the seller to edit their gig from its profile card', () => {
    const { container } = open(<GigCardDisplayItem gig={gig} linkTarget={false} showEditIcon />);
    const profileRow = screen.getByText('Avi Rawat').parentElement!.parentElement!;
    expect(container).toContainElement(profileRow);
    fireEvent.click(profileRow.querySelector('svg')!);
    expect(screen.getByLabelText('Gig route')).toHaveTextContent('/manage_gigs/edit/gig-1');
  });

  it('passes the query to search and renders the count and gig results', () => {
    open(<Gigs type="search" />);
    expect(boundary.search).toHaveBeenCalledWith({
      query: 'query=website',
      from: '0',
      size: '10',
      type: 'forward',
    });
    expect(screen.getByRole('heading', { name: /Results for\s*website/ })).toBeVisible();
    expect(screen.getByText('15 services available')).toBeVisible();
    expect(screen.getByText('A responsive landing page')).toBeVisible();
  });

  it('uses the category in the path alongside the existing filters', () => {
    open(<Gigs type="categories" />, '/categories/programming-tech?delivery_time=2');
    expect(boundary.search).toHaveBeenCalledWith(
      expect.objectContaining({
        query: expect.stringMatching(/query=programming tech.*delivery_time=2/),
      }),
    );
  });

  it.each([
    [{ isLoading: true }, 'Loading gigs'],
    [{ isSuccess: true, data: { gigs: [], total: 0 } }, 'No services found for your search'],
    [{ isError: true }, 'Services issue'],
  ])('renders the search status for %j', (query, message) => {
    boundary.search.mockReturnValue(query);
    open(<Gigs type="search" />);
    expect(screen.getByText(message)).toBeVisible();
  });

  it('moves between pages using the last and first gig sort IDs as cursors', () => {
    const setItemFrom = vi.fn();
    const setPaginationType = vi.fn();
    const { container } = render(
      <GigPaginate
        gigs={[{ ...gig, sortId: 11 }, gig]}
        totalGigs={20}
        showNumbers
        itemsPerPage={10}
        setItemFrom={setItemFrom}
        setPaginationType={setPaginationType}
      />,
    );
    const left = container.querySelector('ul')!.firstElementChild!;
    const right = container.querySelector('ul')!.lastElementChild!;
    fireEvent.click(left);
    expect(setItemFrom).not.toHaveBeenCalled();
    fireEvent.click(right);
    expect(setPaginationType).toHaveBeenLastCalledWith('forward');
    expect(setItemFrom).toHaveBeenLastCalledWith('20');
    fireEvent.click(left);
    expect(setPaginationType).toHaveBeenLastCalledWith('backward');
    expect(setItemFrom).toHaveBeenLastCalledWith('11');
  });

  it.each([
    [1, 'Up to 1 day', 'Up to 1 Day'],
    [2, 'Up to 2 days', 'Up to 2 Days'],
  ])('applies and removes a %s-day delivery filter', (days, option, pill) => {
    open(<DeliveryTimeDropdown />);
    fireEvent.click(screen.getByRole('button', { name: 'Delivery time' }));
    fireEvent.click(screen.getByText(option));
    fireEvent.click(screen.getByText('Apply'));
    expect(screen.getByLabelText('Gig route')).toHaveTextContent(
      'query=website&delivery_time=' + days,
    );
    expect(localStorage.getItem('filterApplied')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: pill }));
    expect(screen.getByLabelText('Gig route')).toHaveTextContent('/search/gigs?query=website');
    expect(screen.getByLabelText('Gig route')).not.toHaveTextContent('delivery_time');
  });

  it('starts a forward or backward search on the selected page cursor', async () => {
    vi.resetModules();
    const { default: FreshPagination } = await import('src/shared/gigs/GigPaginate');
    const setItemFrom = vi.fn();
    const setPaginationType = vi.fn();
    render(
      <FreshPagination
        gigs={[gig]}
        totalGigs={30}
        showNumbers
        itemsPerPage={10}
        setItemFrom={setItemFrom}
        setPaginationType={setPaginationType}
      />,
    );
    fireEvent.click(screen.getByText('3'));
    expect(setPaginationType).toHaveBeenLastCalledWith('forward');
    expect(setItemFrom).toHaveBeenLastCalledWith('20');
    fireEvent.click(screen.getByText('1'));
    expect(setPaginationType).toHaveBeenLastCalledWith('backward');
    expect(setItemFrom).toHaveBeenLastCalledWith('11');
  });

  it('clears the unsubmitted delivery filter and resets the radio choice', () => {
    open(<DeliveryTimeDropdown />);
    const delivery = screen.getByRole('button', { name: 'Delivery time' });
    fireEvent.click(delivery);
    fireEvent.click(screen.getByText('Up to 3 days').closest('li')!.querySelector('input')!);
    fireEvent.click(screen.getByText('Clear All'));
    expect(screen.queryByRole('button', { name: 'Up to 3 Days' })).toBeNull();
    expect(screen.getByLabelText('Gig route')).not.toHaveTextContent('delivery_time');
    fireEvent.click(delivery);
    expect(screen.getByText('Anytime').closest('li')?.querySelector('input')).toBeChecked();
  });

  it('validates budget keystrokes, applies both bounds, and clears the draft and applied budget', () => {
    open(<BudgetDropdown />);
    const budget = screen.getByRole('button', { name: 'Budget' });
    fireEvent.click(budget);
    const min = screen.getByLabelText('MIN.');
    const max = screen.getByLabelText('MAX.');
    for (const bound of [min, max]) {
      expect(fireEvent.keyDown(bound, { key: 'a' })).toBe(false);
      expect(fireEvent.keyDown(bound, { key: '1' })).toBe(true);
    }
    fireEvent.change(min, { target: { value: '25' } });
    fireEvent.change(max, { target: { value: '100' } });
    fireEvent.click(screen.getByText('Apply'));
    expect(screen.getByLabelText('Gig route')).toHaveTextContent('minPrice=25&maxPrice=100');
    fireEvent.click(screen.getByRole('button', { name: '$25 - $100' }));
    expect(screen.getByLabelText('Gig route')).not.toHaveTextContent('minPrice');
    fireEvent.click(budget);
    fireEvent.change(screen.getByLabelText('MIN.'), { target: { value: '50' } });
    fireEvent.click(screen.getByText('Clear All'));
    fireEvent.click(budget);
    expect(screen.getByLabelText('MIN.')).toHaveValue(null);
  });
});
