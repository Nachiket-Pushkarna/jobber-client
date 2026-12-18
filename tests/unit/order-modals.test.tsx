import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { IOrderDocument } from 'src/features/order/interfaces/order.interface';
import ExtendDateModal from 'src/shared/modals/ExtendDateModal';
import ReviewModal from 'src/shared/modals/ReviewModal';

const boundary = vi.hoisted(() => ({
  addReview: vi.fn(),
  requestExtension: vi.fn(),
  error: vi.fn(),
  success: vi.fn()
}));

vi.mock('src/store/store', () => ({
  useAppSelector: (selector: (state: unknown) => unknown) => selector({
    authUser: { username: 'Buyer', country: 'India' }
  })
}));
vi.mock('src/features/order/services/review.service', () => ({
  useAddReviewMutation: () => [boundary.addReview]
}));
vi.mock('src/features/order/services/order.service', () => ({
  useRequestDeliveryDateExtensionMutation: () => [boundary.requestExtension]
}));
vi.mock('src/shared/utils/utils.service', () => ({
  showErrorToast: boundary.error,
  showSuccessToast: boundary.success
}));

const originalDate = '2026-12-04T12:00:00';
const order = {
  orderId: 'order-1', gigId: 'gig-1', sellerId: 'seller-1', buyerId: 'buyer-1',
  sellerImage: 'seller.png', buyerImage: 'buyer.png',
  offer: { oldDeliveryDate: originalDate }
} as IOrderDocument;

beforeEach(() => {
  vi.clearAllMocks();
  boundary.addReview.mockReturnValue({ unwrap: async () => ({}) });
  boundary.requestExtension.mockReturnValue({ unwrap: async () => ({}) });
});

function selectRating(container: HTMLElement, rating: number) {
  const stars = container.querySelectorAll('.text-orange-400 > .absolute > svg');
  expect(stars).toHaveLength(5);
  fireEvent.click(stars[rating - 1]);
}

describe('order review and delivery extension', () => {
  it('requires review text and a rating, then submits the buyer’s review with the correct country', async () => {
    const onClose = vi.fn();
    const { container } = render(<ReviewModal order={order} type="buyer-review" onClose={onClose} />);
    const send = screen.getByRole('button', { name: 'Send' });
    expect(send).toBeDisabled();
    selectRating(container, 5);
    expect(send).toBeDisabled();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Great communication' } });
    expect(send).toBeEnabled();
    fireEvent.click(send);
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(boundary.addReview).toHaveBeenCalledWith({ body: expect.objectContaining({
      reviewerId: 'buyer-1', reviewerUsername: 'Buyer', sellerId: 'seller-1', country: 'India',
      reviewType: 'buyer-review', review: 'Great communication', rating: 5
    }) });
    expect(boundary.success).toHaveBeenCalledWith('Review added successfully.');
  });

  it('shows a submission error and keeps the review open if the gateway rejects it', async () => {
    boundary.addReview.mockReturnValue({ unwrap: async () => { throw { data: { message: 'Review already exists.' } }; } });
    const onClose = vi.fn();
    const { container } = render(<ReviewModal order={order} type="buyer-review" onClose={onClose} />);
    selectRating(container, 5);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Great communication' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(boundary.error).toHaveBeenCalledWith('Review already exists.'));
    expect(boundary.success).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('requires a reason and sends a new date based on the existing deadline', async () => {
    const onClose = vi.fn();
    render(<ExtendDateModal order={order} onClose={onClose} />);
    const send = screen.getByRole('button', { name: 'Send Request' });
    expect(send).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Select number of days' }));
    fireEvent.click(screen.getByText('2', { exact: true }));
    expect(send).toBeDisabled();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Additional device testing.' } });
    fireEvent.click(send);
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    const [{ orderId, body }] = boundary.requestExtension.mock.calls[0];
    expect(orderId).toBe('order-1');
    expect(body).toMatchObject({ originalDate, days: 2, reason: 'Additional device testing.' });
    const proposedDate = new Date(body.newDate);
    expect(proposedDate.getDate()).toBe(6);
    expect(proposedDate.getMonth()).toBe(11);
  });

  it('keeps the extension request open on failure', async () => {
    boundary.requestExtension.mockReturnValue({ unwrap: async () => { throw new Error('Unavailable'); } });
    const onClose = vi.fn();
    render(<ExtendDateModal order={order} onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Select number of days' }));
    fireEvent.click(screen.getByText('1', { exact: true }));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Additional testing.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send Request' }));
    await waitFor(() => expect(boundary.error).toHaveBeenCalledWith('Error sending request'));
    expect(onClose).not.toHaveBeenCalled();
  });
});
