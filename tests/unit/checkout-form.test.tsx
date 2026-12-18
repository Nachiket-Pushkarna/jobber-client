import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import CheckoutForm from 'src/features/order/components/checkout-form/CheckoutForm';

const stripe = vi.hoisted(() => ({
  useStripe: vi.fn(),
  useElements: vi.fn(),
  confirmPayment: vi.fn(),
  retrievePaymentIntent: vi.fn(),
  getElement: vi.fn(),
}));
vi.mock('@stripe/react-stripe-js', () => ({
  useStripe: stripe.useStripe,
  useElements: stripe.useElements,
  PaymentElement: ({ onReady }: { onReady: () => void }) => (
    <button type="button" onClick={onReady}>
      Payment fields ready
    </button>
  ),
}));

const offer = {
  gigTitle: 'Test package',
  description: 'One landing page',
  deliveryInDays: 2,
  price: 50,
  oldDeliveryDate: '2026-12-01T12:00:00',
  newDeliveryDate: '2026-12-03T12:00:00',
  accepted: false,
  cancelled: false,
};
const renderCheckoutForm = () => render(<CheckoutForm gigId="gig/one" offer={offer} />);

beforeEach(() => {
  vi.resetAllMocks();
  stripe.getElement.mockReturnValue({});
  stripe.useStripe.mockReturnValue({
    confirmPayment: stripe.confirmPayment,
    retrievePaymentIntent: stripe.retrievePaymentIntent,
  });
  stripe.useElements.mockReturnValue({ getElement: stripe.getElement });
});

afterEach(() => window.history.replaceState(null, '', '/'));

describe('Stripe checkout form', () => {
  it('waits for Stripe and avoids submitting before its fields are ready', () => {
    stripe.useStripe.mockReturnValue(null);
    stripe.useElements.mockReturnValue(null);
    renderCheckoutForm();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm & Pay' }));
    expect(stripe.confirmPayment).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Payment fields ready' }));
    expect(screen.getByText('Confirm & Pay')).toBeVisible();
  });

  it('submits payment with an absolute, encoded return URL containing the offer', async () => {
    stripe.confirmPayment.mockResolvedValue({
      error: { type: 'card_error', message: 'Card declined.' },
    });
    renderCheckoutForm();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm & Pay' }));
    expect(await screen.findByText('Card declined.')).toBeVisible();
    const [{ elements, confirmParams }] = stripe.confirmPayment.mock.calls[0];
    const destination = new URL(confirmParams.return_url);
    expect(elements.getElement).toBe(stripe.getElement);
    expect(destination.origin).toBe(window.location.origin);
    expect(destination.pathname).toBe('/gig/order/requirement/gig%2Fone');
    expect(JSON.parse(destination.searchParams.get('offer') ?? '{}')).toEqual(offer);
    expect(Date.parse(destination.searchParams.get('order_date') ?? '')).not.toBeNaN();
  });

  it.each([
    ['validation_error', 'Check card details.', 'Check card details.'],
    ['api_error', 'Provider unavailable.', 'An unexpected error occurred'],
  ])('reports %s and restores the payment button', async (type, message, display) => {
    let finish!: (value: object) => void;
    stripe.confirmPayment.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    renderCheckoutForm();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm & Pay' }));
    expect(screen.queryByText('Confirm & Pay')).not.toBeInTheDocument();
    await act(async () => {
      finish({ error: { type, message } });
    });
    expect(screen.getByText(display)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Confirm & Pay' })).toBeVisible();
  });

  it.each([
    ['succeeded', 'Payment succeeded!'],
    ['processing', 'Your payment is processing.'],
    ['requires_payment_method', 'Your payment was not successful, please try again.'],
    ['requires_action', 'Something went wrong.'],
  ])('displays the returned payment status %s', async (status, message) => {
    window.history.replaceState(null, '', '/?payment_intent_client_secret=test-secret');
    stripe.retrievePaymentIntent.mockResolvedValue({ paymentIntent: { status } });
    renderCheckoutForm();
    expect(await screen.findByText(message)).toBeVisible();
    expect(stripe.retrievePaymentIntent).toHaveBeenCalledExactlyOnceWith('test-secret');
  });

  it('skips payment lookup on a fresh checkout', () => {
    renderCheckoutForm();
    expect(stripe.retrievePaymentIntent).not.toHaveBeenCalled();
  });
});
