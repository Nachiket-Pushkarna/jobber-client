import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addAuthUser } from 'src/features/auth/reducers/auth.reducer';
import type { IOrderDocument } from 'src/features/order/interfaces/order.interface';
import DeliverWorkModal from 'src/shared/modals/DeliverWorkModal';
import ExtendDateModal from 'src/shared/modals/ExtendDateModal';
import OfferModal from 'src/shared/modals/OfferModal';
import ReviewModal from 'src/shared/modals/ReviewModal';
import { jsonResponse, mockApi, renderIntegration } from './testHarness';

vi.mock('src/shared/utils/utils.service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('src/shared/utils/utils.service')>()),
  showErrorToast: vi.fn(),
  showSuccessToast: vi.fn()
}));

const order = {
  orderId: 'order-1',
  gigId: 'gig-1',
  sellerId: 'seller-1',
  sellerUsername: 'Seller One',
  sellerImage: 'https://example.test/seller.jpg',
  buyerId: 'buyer-1',
  buyerUsername: 'Buyer One',
  buyerImage: 'https://example.test/buyer.jpg',
  offer: { gigTitle: 'Landing page', oldDeliveryDate: '2026-12-04T12:00:00.000Z', newDeliveryDate: '2026-12-04T12:00:00.000Z' }
} as IOrderDocument;

describe('order actions integration', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('submits a buyer review through the API and closes the review dialog after success', async () => {
    const requests = mockApi(async (request) => {
      expect(request.method).toBe('POST');
      expect(new URL(request.url).pathname).toBe('/api/gateway/v1/review');
      return jsonResponse({ message: 'Review created successfully.' });
    });
    const onClose = vi.fn();
    const { store } = renderIntegration(<ReviewModal order={order} type="buyer-review" onClose={onClose} />);
    store.dispatch(addAuthUser({ authInfo: {
      id: 1, username: 'Buyer One', email: 'buyer@example.test', country: 'India', emailVerified: 1,
      profilePicture: 'https://example.test/buyer.jpg'
    } }));
    const user = userEvent.setup();

    await user.type(screen.getByRole('textbox'), 'Clear communication and great work.');
    const stars = document.querySelectorAll('.text-orange-400 > .absolute > svg');
    expect(stars).toHaveLength(5);
    fireEvent.click(stars[4]);
    await user.click(screen.getByRole('button', { name: 'Send' }));

    await waitFor(() => expect(requests).toHaveLength(1));
    const body = await requests[0].clone().json();
    expect(body).toMatchObject({
      gigId: 'gig-1', reviewerId: 'buyer-1', sellerId: 'seller-1', orderId: 'order-1',
      reviewerUsername: 'Buyer One', country: 'India', reviewType: 'buyer-review',
      review: 'Clear communication and great work.', rating: 5
    });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('sends a delivery extension request with selected days, dates, and reason', async () => {
    const requests = mockApi(async (_request) => jsonResponse({ message: 'Extension requested.' }));
    const onClose = vi.fn();
    renderIntegration(<ExtendDateModal order={order} onClose={onClose} />);
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Select number of days' }));
    await user.click(screen.getByText('3', { exact: true }));
    await user.type(screen.getByRole('textbox'), 'I need time for additional testing.');
    await user.click(screen.getByRole('button', { name: 'Send Request' }));

    await waitFor(() => expect(requests).toHaveLength(1));
    expect(new URL(requests[0].url).pathname).toBe('/api/gateway/v1/order/extension/order-1');
    expect(requests[0].method).toBe('PUT');
    expect(await requests[0].clone().json()).toMatchObject({
      originalDate: order.offer.oldDeliveryDate,
      days: 3,
      reason: 'I need time for additional testing.'
    });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('delivers an uploaded file and response to the buyer through the order API', async () => {
    const requests = mockApi(async (_request) => jsonResponse({ message: 'Work delivered.' }));
    const onClose = vi.fn();
    const { container } = renderIntegration(<DeliverWorkModal order={order} onClose={onClose} />);
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['finished work'], 'delivery.zip', { type: 'application/zip' });
    fireEvent.change(input, { target: { files: [file] } });
    await userEvent.setup().type(screen.getByPlaceholderText('Add a response to buyer...'), 'The final files are attached.');
    await userEvent.setup().click(screen.getByRole('button', { name: 'Deliver' }));

    await waitFor(() => expect(requests).toHaveLength(1));
    expect(new URL(requests[0].url).pathname).toBe('/api/gateway/v1/order/deliver-order/order-1');
    expect(requests[0].method).toBe('PUT');
    expect(await requests[0].clone().json()).toMatchObject({
      message: 'The final files are attached.',
      fileName: 'delivery.zip',
      fileType: 'zip',
      file: expect.stringMatching(/^data:application\/zip;base64,/)
    });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('sends a custom gig offer in the current conversation through the chat API', async () => {
    const requests = mockApi(async (_request) => jsonResponse({ messageData: { _id: 'message-1' } }));
    renderIntegration(
      <OfferModal
        header="Send a custom offer"
        gigTitle="  Landing page  "
        authUser={{ username: 'Seller One', profilePicture: 'https://example.test/seller.jpg' } as never}
        receiver={{ username: 'Buyer One', profilePicture: 'https://example.test/buyer.jpg' }}
        singleMessage={{ conversationId: 'conversation-1', gigId: 'gig-1', sellerId: 'seller-1', buyerId: 'buyer-1' } as never}
        cancelBtnHandler={vi.fn()}
      />
    );
    const user = userEvent.setup();

    await user.type(screen.getByPlaceholderText('Write a description...'), 'A custom responsive page.');
    await user.type(screen.getByPlaceholderText('Enter custom price'), '125');
    await user.click(screen.getByRole('button', { name: 'Expected delivery' }));
    await user.click(screen.getByText('2 Days Delivery'));
    await user.click(screen.getByRole('button', { name: 'Send Offer' }));

    await waitFor(() => expect(requests).toHaveLength(1));
    expect(new URL(requests[0].url).pathname).toBe('/api/gateway/v1/message');
    expect(requests[0].method).toBe('POST');
    expect(await requests[0].clone().json()).toMatchObject({
      conversationId: 'conversation-1', gigId: 'gig-1', senderUsername: 'Seller One', receiverUsername: 'Buyer One', hasOffer: true,
      offer: { gigTitle: 'Landing page', description: 'A custom responsive page.', price: 125, deliveryInDays: 2, accepted: false, cancelled: false }
    });
  });
});
