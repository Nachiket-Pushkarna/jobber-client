import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import Checkout from 'src/features/order/components/Checkout';
import OrderDetailsTable from 'src/features/order/components/OrderDetailsTable';
import TableTotal from 'src/features/order/components/Invoice/components/TableTotal';
import Requirement from 'src/features/order/components/Requirement';
import { OrderContext } from 'src/features/order/context/OrderContext';
import ManageOrdersTable from 'src/features/seller/components/dashboard/components/ManageOrdersTable';

const boundary = vi.hoisted(() => ({
  dispatch: vi.fn(),
  createOrderIntent: vi.fn(),
  createOrder: vi.fn(),
  getGig: vi.fn(),
  getBuyer: vi.fn(),
  refetchBuyer: vi.fn(),
  error: vi.fn(),
  invoice: { url: 'blob:fixture-invoice' as string | null, loading: false, error: null as Error | null }
}));

vi.mock('src/store/store', () => ({
  useAppDispatch: () => boundary.dispatch,
  useAppSelector: (selector: (state: unknown) => unknown) => selector({
    authUser: { id: 1, username: 'Buyer', email: 'buyer@example.test' }
  })
}));
vi.mock('src/features/order/services/order.service', () => ({
  useCreateOrderIntentMutation: () => [boundary.createOrderIntent],
  useCreateOrderMutation: () => [boundary.createOrder, { isLoading: false }]
}));
vi.mock('src/features/gigs/services/gigs.service', () => ({
  useGetGigByIdQuery: (...args: unknown[]) => boundary.getGig(...args)
}));
vi.mock('src/features/buyer/services/buyer.service', () => ({
  useGetCurrentBuyerByUsernameQuery: () => boundary.getBuyer()
}));
vi.mock('@stripe/stripe-js', () => ({ loadStripe: () => Promise.resolve(null) }));
vi.mock('@stripe/react-stripe-js', () => ({ Elements: ({ children }: { children: ReactNode }) => <section>{children}</section> }));
vi.mock('src/features/order/components/checkout-form/CheckoutForm', () => ({ default: () => <p>Payment form</p> }));
vi.mock('src/features/order/components/Invoice/Invoice', () => ({ default: () => null }));
vi.mock('src/shared/utils/utils.service', async (original) => ({
  ...await original<typeof import('src/shared/utils/utils.service')>(),
  showErrorToast: boundary.error
}));
vi.mock('@react-pdf/renderer', () => ({
  StyleSheet: { create: <T,>(styles: T) => styles },
  View: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Text: ({ children }: { children: ReactNode }) => <span>{children}</span>,
  BlobProvider: ({ children }: { children: (result: typeof boundary.invoice) => ReactNode }) => children(boundary.invoice)
}));

const gig = {
  _id: 'gig-1', sellerId: 'seller-1', username: 'Seller', email: 'seller@example.test',
  title: 'React landing page', basicTitle: 'Starter', basicDescription: 'One page', description: 'Responsive page',
  coverImage: 'cover.png', profilePicture: 'avatar.png'
};
const buyer = { _id: 'buyer-1', username: 'Buyer', email: 'buyer@example.test', profilePicture: 'buyer.png' };
const delivery = '2026-12-04T12:00:00';
const offer = {
  gigTitle: gig.title, price: 50, description: 'One page', deliveryInDays: 2,
  oldDeliveryDate: delivery, newDeliveryDate: delivery, accepted: false, cancelled: false
};
const order = {
  offer, orderId: 'order-1', buyerUsername: buyer.username, buyerImage: buyer.profilePicture,
  sellerUsername: gig.username, price: 50, status: 'in progress', events: {}
} as React.ComponentProps<typeof ManageOrdersTable>['orders'][number];

const routerOptions = { v7_startTransition: true, v7_relativeSplatPath: true };
const initialParams = new URLSearchParams({ offer: JSON.stringify(offer), payment_intent: 'pi_Test1', order_date: delivery });
const renderCheckout = (params = initialParams) => render(
  <MemoryRouter initialEntries={['/gig/checkout/gig-1?' + params]} future={routerOptions}>
    <Routes><Route path="/gig/checkout/:gigId" element={<Checkout />} /></Routes>
  </MemoryRouter>
);
const renderRequirement = (params = initialParams) => render(
  <MemoryRouter initialEntries={['/gig/order/requirement/gig-1?' + params]} future={routerOptions}>
    <Routes>
      <Route path="/gig/order/requirement/:gigId" element={<Requirement />} />
      <Route path="/orders/:orderId/activities" element={<h1>Order activities</h1>} />
    </Routes>
  </MemoryRouter>
);

beforeEach(() => {
  vi.clearAllMocks();
  boundary.getGig.mockReturnValue({ isSuccess: true, currentData: { gig }, data: { gig } });
  boundary.getBuyer.mockReturnValue({ currentData: { buyer } });
  boundary.createOrderIntent.mockReturnValue({ unwrap: async () => ({ clientSecret: 'test-client-secret', paymentIntentId: 'pi_Test1' }) });
  boundary.createOrder.mockReturnValue({ unwrap: async () => ({ order }) });
  boundary.invoice = { url: 'blob:fixture-invoice', loading: false, error: null };
});

describe('checkout and orders', () => {
  it('loads a direct checkout link and renders the payment form after creating an intent', async () => {
    renderCheckout();
    expect(await screen.findByText('Payment form')).toBeVisible();
    expect(boundary.createOrderIntent).toHaveBeenCalledWith({ gigId: 'gig-1', price: 50 });
    expect(screen.getByText('$2.75')).toBeVisible();
    expect(screen.getByText('$52.75')).toBeVisible();
    expect(JSON.parse(window.localStorage.getItem('paymentIntentId') ?? 'null')).toBe('pi_Test1');
  });

  it('blocks self-purchase regardless of username case', () => {
    boundary.getGig.mockReturnValue({ currentData: { gig: { ...gig, username: 'BUYER' } } });
    renderCheckout();
    expect(screen.getByText('You cannot buy your own gig.')).toBeVisible();
    expect(boundary.createOrderIntent).not.toHaveBeenCalled();
  });

  it.each(['{bad json', '{"price":0}', ''])('handles an invalid checkout offer (%j) without a payment call', (value) => {
    renderCheckout(new URLSearchParams({ offer: value }));
    expect(screen.getByText(/Checkout details are missing or invalid/)).toBeVisible();
    expect(boundary.createOrderIntent).not.toHaveBeenCalled();
  });

  it('creates an order with separate buyer and seller identities and the payment reference', async () => {
    renderRequirement();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Include dark mode.' } });
    fireEvent.click(screen.getByRole('button', { name: /Start Order/i }));
    expect(await screen.findByRole('heading', { name: 'Order activities' })).toBeVisible();
    expect(boundary.createOrder).toHaveBeenCalledWith(expect.objectContaining({
      buyerId: 'buyer-1', buyerUsername: 'Buyer',
      sellerId: 'seller-1', sellerUsername: 'Seller',
      paymentIntent: 'pi_Test1', requirements: 'Include dark mode.',
      offer: expect.objectContaining({ accepted: true, price: 50 })
    }));
  });

  it('keeps order creation disabled when the cached buyer belongs to another session', () => {
    boundary.getBuyer.mockReturnValue({ currentData: { buyer: { ...buyer, email: 'other@example.test' } }, refetch: boundary.refetchBuyer });
    renderRequirement();
    expect(screen.getByText(/could not verify your buyer profile/i)).toBeVisible();
    expect(screen.getByRole('button', { name: /Start Order/i })).toBeDisabled();
    expect(boundary.createOrder).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Reload buyer profile' }));
    expect(boundary.refetchBuyer).toHaveBeenCalledOnce();
  });

  it('keeps the payment form hidden after payment-intent creation fails', async () => {
    boundary.createOrderIntent.mockReturnValue({ unwrap: async () => { throw new Error('Unavailable'); } });
    renderCheckout();
    await waitFor(() => expect(boundary.error).toHaveBeenCalledWith('Error with checkout.'));
    expect(screen.queryByText('Payment form')).toBeNull();
    expect(localStorage.getItem('paymentIntentId')).toBeNull();
  });

  it.each([
    [{ isFetching: true }, 'Loading gig…'],
    [{}, 'Could not load this gig. Reopen checkout from the gig or offer.']
  ])('shows the gig-fetch state before checkout (%j)', (query, message) => {
    boundary.getGig.mockReturnValue(query);
    renderCheckout();
    expect(screen.getByText(message)).toBeVisible();
    expect(boundary.createOrderIntent).not.toHaveBeenCalled();
  });

  it.each([
    [{ isFetching: true }, 'Loading your checkout details…'],
    [{}, 'We could not load this gig. Reload this page to try again.'],
    [{ isSuccess: true, data: { gig: { ...gig, email: 'BUYER@EXAMPLE.TEST' } } }, 'You cannot start an order for your own gig.']
  ])('explains why Start Order is disabled for a gig response (%j)', (query, message) => {
    boundary.getGig.mockReturnValue(query);
    renderRequirement();
    expect(screen.getByText(message)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Start Order' })).toBeDisabled();
  });

  it('requires a valid payment reference before starting an order', () => {
    const params = new URLSearchParams(initialParams);
    params.delete('payment_intent');
    renderRequirement(params);
    expect(screen.getByText('This page is missing a payment reference.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Start Order' })).toBeDisabled();
    expect(boundary.createOrder).not.toHaveBeenCalled();
  });

  it.each([
    [{ data: { message: 'Order service unavailable' } }, 'Order service unavailable'],
    [new Error('Network failure'), 'Could not start your order. Check your orders before trying again.']
  ])('reports a rejected Start Order mutation and retains the payment reference', async (error, message) => {
    boundary.createOrder.mockReturnValue({ unwrap: async () => { throw error; } });
    localStorage.setItem('paymentIntentId', '"pi_Test1"');
    renderRequirement();
    fireEvent.click(screen.getByRole('button', { name: 'Start Order' }));
    expect(await screen.findByText(message)).toBeVisible();
    expect(boundary.error).toHaveBeenCalledWith(message);
    expect(localStorage.getItem('paymentIntentId')).toBe('"pi_Test1"');
  });

  it('offers a preview tab and a PDF download on the requirements page', () => {
    renderRequirement();
    expect(screen.getByRole('link', { name: 'View invoice' })).toHaveAttribute('target', '_blank');
    expect(screen.getByRole('link', { name: 'Download invoice' }).getAttribute('download')).toMatch(/^JI\d+\.pdf$/);
  });

  it.each([
    [{ url: null, loading: true, error: null }, 'Preparing invoice…'],
    [{ url: null, loading: false, error: new Error('PDF failed') }, 'Could not prepare your invoice.']
  ])('shows the invoice status in checkout and in opened order details', (state, text) => {
    boundary.invoice = state;
    const requirements = renderRequirement();
    expect(screen.getByText(text)).toBeVisible();
    requirements.unmount();

    render(<MemoryRouter future={routerOptions}>
      <OrderDetailsTable order={{ ...order, invoiceId: 'INV-1', dateOrdered: delivery, quantity: 1 }}
        authUser={{ username: buyer.username } as React.ComponentProps<typeof OrderDetailsTable>['authUser']} />
    </MemoryRouter>);
    fireEvent.click(screen.getByText('Your order details').parentElement!.querySelector('svg')!);
    expect(screen.getByText(text)).toBeVisible();
    expect(screen.queryByRole('link', { name: 'View invoice' })).toBeNull();
  });

  it('links explicitly to the order invoice preview and download after expanding order details', () => {
    const authUser = { username: buyer.username } as React.ComponentProps<typeof OrderDetailsTable>['authUser'];
    render(<MemoryRouter future={routerOptions}>
      <OrderDetailsTable order={{ ...order, dateOrdered: delivery, quantity: 1 }} authUser={authUser} />
    </MemoryRouter>);
    fireEvent.click(screen.getByText('Your order details').parentElement!.querySelector('svg')!);
    expect(screen.getByRole('link', { name: 'View invoice' })).toHaveAttribute('href', 'blob:fixture-invoice');
    expect(screen.getByRole('link', { name: 'Download invoice' })).toHaveAttribute('download', 'order-1.pdf');
  });

  it('includes quantity and the service fee in the PDF invoice total', () => {
    const invoice = {
      buyerUsername: 'Buyer', invoiceId: 'invoice-1', orderId: 'order-1', date: delivery,
      orderService: [
        { service: 'Landing page', price: 25, quantity: 2 },
        { service: 'Service Fee', price: 2.75, quantity: 1 }
      ]
    };
    render(
      <OrderContext.Provider value={{ orderInvoice: invoice }}>
        <TableTotal />
      </OrderContext.Provider>
    );
    expect(screen.getByText('Total: $52.75')).toBeVisible();
  });

  it('links a seller’s active order to its activities and shows the buyer name', () => {
    render(
      <MemoryRouter future={routerOptions}>
        <ManageOrdersTable type="active" orderTypes={1} orders={[order]} />
      </MemoryRouter>
    );
    expect(screen.getByText('Buyer', { selector: 'span' })).toBeVisible();
    expect(screen.getByRole('link', { name: gig.title })).toHaveAttribute('href', '/orders/order-1/activities');
    expect(screen.getByText('in progress')).toBeVisible();
  });
});
