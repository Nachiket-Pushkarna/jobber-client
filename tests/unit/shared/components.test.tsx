import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import FeaturedExperts from 'src/features/home/components/FeaturedExperts';
import Alert from 'src/shared/alert/Alert';
import Button from 'src/shared/button/button';
import Dropdown from 'src/shared/dropdown/Dropdown';
import HeaderSearchInput from 'src/shared/header/components/HeaderSearchInput';
import TextAreaInput from 'src/shared/inputs/TextAreaInput';
import TextInput from 'src/shared/inputs/TextInput';
import ApprovalModal from 'src/shared/modals/ApprovalModal';
import PageMessage from 'src/shared/page-message/PageMessage';
import { emptySellerData } from 'src/shared/utils/static-data';

const routerOptions = { v7_startTransition: true, v7_relativeSplatPath: true };

describe('shared controls', () => {
  it('ignores clicks on a disabled button and forwards a later enabled click', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    const { rerender } = render(<Button label="Save" type="button" onClick={onClick} disabled />);
    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toBeDisabled();
    await user.click(button);
    expect(onClick).not.toHaveBeenCalled();
    rerender(<Button label="Save" type="button" onClick={onClick} />);
    await user.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('forwards the DOM ref and change event from a text input', () => {
    const ref = createRef<HTMLInputElement>();
    const change = vi.fn();
    render(<TextInput ref={ref} name="username" type="text" placeholder="Username" required onChange={change} />);
    const input = screen.getByRole('textbox');
    expect(ref.current).toBe(input);
    expect(input).toBeRequired();
    fireEvent.change(input, { target: { value: 'Buyer' } });
    expect(change).toHaveBeenCalledOnce();
    expect(input).toHaveValue('Buyer');
  });

  it('preserves a read-only multiline delivery description', () => {
    render(<TextAreaInput readOnly value={'First line\nSecond line'} rows={4} />);
    expect(screen.getByRole('textbox')).toHaveValue('First line\nSecond line');
    expect(screen.getByRole('textbox')).toHaveAttribute('readonly');
    expect(screen.getByRole('textbox')).toHaveAttribute('rows', '4');
  });

  it('exposes errors through the alert role', () => {
    render(<Alert type="error" message="Order could not be loaded." />);
    expect(screen.getByRole('alert')).toHaveTextContent('Order could not be loaded.');
  });

  it('offers explicit confirmation and cancellation in the approval modal', async () => {
    const onClick = vi.fn();
    const onClose = vi.fn();
    const modal = { header: 'Approve work?', body: 'Confirm delivery.', btnText: 'Approve', btnColor: 'bg-green-700' };
    const user = userEvent.setup();
    const { rerender } = render(<ApprovalModal approvalModalContent={modal} onClick={onClick} onClose={onClose} />);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await user.click(screen.getByRole('button', { name: 'Approve' }));
    expect(onClose).toHaveBeenCalledOnce();
    expect(onClick).toHaveBeenCalledOnce();

    rerender(<ApprovalModal approvalModalContent={modal} onClick={onClick} onClose={onClose} hideCancel />);
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
  });

  it('restores all dropdown choices when a user clears a search and closes from the clear icon', () => {
    render(<Dropdown text="Choose service" values={['Design', 'Development']} maxHeight="200" showSearchInput />);
    fireEvent.click(screen.getByRole('button', { name: 'Choose service' }));
    const search = screen.getByRole('textbox');
    fireEvent.change(search, { target: { value: 'Design' } });
    expect(screen.getByText('Design')).toBeVisible();
    expect(screen.queryByText('Development')).toBeNull();
    fireEvent.change(search, { target: { value: '' } });
    expect(screen.getByText('Development')).toBeVisible();
    fireEvent.click(search.parentElement!.querySelector('svg')!);
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByRole('button', { name: 'Choose service' })).toBeVisible();
  });
});

describe('public navigation', () => {
  it('encodes a trimmed search term when submitted from the keyboard', async () => {
    const Search = () => <p>{new URLSearchParams(useLocation().search).get('query')}</p>;
    render(
      <MemoryRouter future={routerOptions}>
        <Routes>
          <Route path="/" element={<HeaderSearchInput />} />
          <Route path="/search/gigs" element={<Search />} />
        </Routes>
      </MemoryRouter>
    );
    await userEvent.setup().type(screen.getByRole('textbox'), '  React & Vite  {Enter}');
    expect(await screen.findByText('React & Vite')).toBeVisible();
  });

  it('returns an error page visitor to the homepage', async () => {
    render(
      <MemoryRouter initialEntries={['/missing']} future={routerOptions}>
        <Routes>
          <Route path="/missing" element={<PageMessage header="Page not found" body="This page is unavailable." />} />
          <Route path="/" element={<h1>Jobber Home</h1>} />
        </Routes>
      </MemoryRouter>
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'Go Back' }));
    expect(await screen.findByRole('heading', { name: 'Jobber Home' })).toBeVisible();
  });

  it('links a featured expert to the public seller profile', () => {
    const seller = { ...emptySellerData, username: 'Avi Rawat', _id: 'seller-1', ratingSum: 10, ratingsCount: 2 };
    render(<MemoryRouter future={routerOptions}><FeaturedExperts sellers={[seller]} /></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'Avi Rawat' })).toBeVisible();
    const profileLink = screen.getByRole<HTMLAnchorElement>('link', { name: 'View Profile' });
    expect(profileLink.pathname).toBe('/seller_profile/avi%20rawat/seller-1/view');
  });
});
