import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import AddSeller from 'src/features/seller/components/AddSeller';
import type { RootState } from 'src/store/store';

const boundary = vi.hoisted(() => ({
  state: {} as RootState,
  dispatch: vi.fn(),
  create: vi.fn(),
  unwrap: vi.fn(),
  error: vi.fn(),
  loading: false,
}));

vi.mock('src/store/store', () => ({
  useAppDispatch: () => boundary.dispatch,
  useAppSelector: (select: (state: RootState) => unknown) => select(boundary.state),
}));

vi.mock('src/features/seller/services/seller.service', () => ({
  useCreateSellerMutation: () => [boundary.create, { isLoading: boundary.loading }],
}));

vi.mock('src/shared/utils/utils.service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('src/shared/utils/utils.service')>()),
  showErrorToast: boundary.error,
}));

beforeEach(() => {
  vi.resetAllMocks();
  boundary.state = {
    authUser: {
      id: 5,
      username: 'Avi Rawat',
      email: 'avi@example.com',
      profilePicture: 'avi.png',
      profilePublicId: 'avatars/avi',
      country: 'India',
      emailVerified: 1,
    },
    buyer: { _id: 'buyer-1', isSeller: false },
  } as RootState;
  boundary.loading = false;
  boundary.create.mockReturnValue({ unwrap: boundary.unwrap });
  boundary.unwrap.mockResolvedValue({ seller: { _id: 'seller-1', username: 'Avi Rawat' } });
});

function Location() {
  return <output aria-label="Current route">{useLocation().pathname}</output>;
}

function open() {
  return render(
    <MemoryRouter
      initialEntries={['/seller_onboarding']}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <AddSeller />
      <Location />
    </MemoryRouter>,
  );
}

function named(name: string) {
  return document.querySelector<HTMLInputElement | HTMLTextAreaElement>('[name="' + name + '"]')!;
}

function set(name: string, value: string) {
  fireEvent.change(named(name), { target: { value } });
}

function choose(label: string, option: string) {
  const button = screen.getAllByRole('button', { name: label })[0];
  const dropdown = button.parentElement!;
  fireEvent.click(button);
  fireEvent.click(within(dropdown).getByText(option, { exact: true }));
}

function fillProfile() {
  const year = String(new Date().getFullYear() - 3);
  set('fullname', 'Avi Rawat');
  set('oneliner', 'Builds accessible websites');
  set('description', 'Designs and builds websites');
  set('responseTime', '3');
  set('title', 'Developer');
  set('company', 'Acme');
  choose('Start Year', year);
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.change(screen.getByPlaceholderText('Write description...'), {
    target: { value: 'Built the company website.' },
  });
  set('university', 'Design College');
  set('major', 'Design');
  choose('Country', 'India');
  choose('Title', 'B.A.');
  choose('Year', year);
  set('skill', 'React');
  set('language', 'English');
  choose('Level', 'Fluent');
}

function submit() {
  fireEvent.click(screen.getByRole('button', { name: 'Create Profile' }));
}

describe('seller onboarding', () => {
  it('shows validation errors and avoids creating a blank profile', async () => {
    open();
    submit();
    expect(await screen.findByText(/You have \d+ errors/)).toBeVisible();
    expect(boundary.create).not.toHaveBeenCalled();
  });

  it('shows the email verification prompt for an unverified account', () => {
    boundary.state.authUser = { ...boundary.state.authUser, emailVerified: 0 };
    open();
    expect(screen.getByText('Please verify your email.')).toBeVisible();
  });

  it('updates character counts, blocks typing past the limits and rejects negative response hours', () => {
    open();
    const tagline = named('oneliner');
    const description = named('description');
    set('oneliner', 'x'.repeat(70));
    set('description', 'y'.repeat(600));
    expect(screen.getByText('0/70 Characters')).toBeVisible();
    expect(screen.getByText('0/600 Characters')).toBeVisible();
    for (const field of [tagline, description]) {
      expect(fireEvent.keyDown(field, { key: 'x' })).toBe(false);
      expect(fireEvent.keyDown(field, { key: 'Backspace' })).toBe(true);
    }
    set('responseTime', '-3');
    expect(named('responseTime')).toHaveValue(null);
    set('responseTime', '4');
    expect(named('responseTime')).toHaveValue(4);
  });

  it('creates a valid profile, stores the seller and navigates to their profile editor', async () => {
    localStorage.setItem('becomeASeller', 'true');
    const { unmount } = open();
    fillProfile();
    submit();
    await waitFor(() =>
      expect(screen.getByLabelText('Current route')).toHaveTextContent(
        '/seller_profile/avi rawat/seller-1/edit',
      ),
    );
    expect(boundary.create).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'avi@example.com',
        profilePublicId: 'avatars/avi',
        fullName: 'Avi Rawat',
        skills: ['React'],
        responseTime: 3,
        socialLinks: [],
        certificates: [],
        languages: [{ language: 'English', level: 'Fluent' }],
      }),
    );
    expect(boundary.dispatch).toHaveBeenCalledWith(
      expect.objectContaining({ payload: expect.objectContaining({ isSeller: true }) }),
    );
    unmount();
    expect(localStorage.getItem('becomeASeller')).toBeNull();
  });

  it.each([
    ['missing seller ID', 'Could not load the created seller profile.'],
    ['failed request', 'Error creating seller profile.'],
  ])('stays on the form after a %s', async (outcome, error) => {
    if (outcome === 'missing seller ID') boundary.unwrap.mockResolvedValue({});
    else boundary.unwrap.mockRejectedValue(new Error('Request failed'));
    open();
    fillProfile();
    submit();
    await waitFor(() => expect(boundary.error).toHaveBeenCalledWith(error));
    expect(boundary.dispatch).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Current route')).toHaveTextContent('/seller_onboarding');
  });
});
