import { EventEmitter } from 'node:events';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import DeliveryTimer from 'src/features/order/components/DeliveryTimer';
import Order from 'src/features/order/components/Order';
import OrderDelivered from 'src/features/order/components/order-activities/components/OrderDelivered';
import OrderReview from 'src/features/order/components/order-activities/components/OrderReview';
import { OrderContext } from 'src/features/order/context/OrderContext';
import type { IOrderDocument } from 'src/features/order/interfaces/order.interface';

const boundary = vi.hoisted(() => ({
  socket: null as unknown as EventEmitter,
  query: vi.fn(),
  extend: vi.fn(),
  approve: vi.fn(),
  reviews: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  file: vi.fn(),
  download: vi.fn(),
  account: { username: 'Buyer', email: 'buyer@example.test' },
}));
vi.mock('src/sockets/socket.service', () => ({
  get socket() {
    return boundary.socket;
  },
  socketService: { setupSocketConnection: () => boundary.socket },
}));
vi.mock('src/store/store', () => ({
  useAppSelector: (selector: (state: unknown) => unknown) =>
    selector({ authUser: boundary.account }),
}));
vi.mock('src/features/order/services/order.service', () => ({
  useGetOrderByOrderIdQuery: boundary.query,
  useUpdateDeliveryDateMutation: () => [boundary.extend],
  useApproveOrderMutation: () => [boundary.approve],
}));
vi.mock('src/features/order/services/review.service', () => ({
  useGetReviewsByOrderIdQuery: boundary.reviews,
}));
vi.mock('src/shared/utils/utils.service', async (original) => ({
  ...(await original<typeof import('src/shared/utils/utils.service')>()),
  showSuccessToast: boundary.success,
  showErrorToast: boundary.error,
  getFileBlob: boundary.file,
  downloadFile: boundary.download,
}));
vi.mock('src/shared/modals/DeliverWorkModal', () => ({
  default: ({ onClose }: { onClose: () => void }) => (
    <button onClick={onClose}>Close delivery editor</button>
  ),
}));
vi.mock('src/shared/modals/ExtendDateModal', () => ({
  default: ({ onClose }: { onClose: () => void }) => (
    <button onClick={onClose}>Close extension editor</button>
  ),
}));
vi.mock('src/shared/modals/ReviewModal', () => ({
  default: ({ type, onClose }: { type: string; onClose: () => void }) => (
    <button onClick={onClose}>{type} editor</button>
  ),
}));
vi.mock('src/features/chat/components/chatbox/ChatBox', () => ({
  default: ({ onClose }: { onClose: () => void }) => (
    <button onClick={onClose}>Close order chat</button>
  ),
}));
vi.mock('src/features/order/components/Invoice/Invoice', () => ({ default: () => null }));
vi.mock('@react-pdf/renderer', () => ({
  BlobProvider: ({
    children,
  }: {
    children: (result: { url: string; loading: boolean; error: null }) => React.ReactNode;
  }) => children({ url: 'blob:invoice-fixture', loading: false, error: null }),
}));

const date = '2026-12-04T12:00:00';
const order: IOrderDocument = {
  offer: {
    gigTitle: 'Website',
    description: 'One site',
    deliveryInDays: 2,
    price: 50,
    oldDeliveryDate: date,
    newDeliveryDate: date,
    accepted: true,
    cancelled: false,
  },
  buyerUsername: 'Buyer',
  buyerEmail: 'buyer@example.test',
  buyerId: 'buyer-1',
  buyerImage: 'buyer.png',
  sellerUsername: 'Seller',
  sellerEmail: 'seller@example.test',
  sellerId: 'seller-1',
  sellerImage: 'seller.png',
  gigId: 'gig-1',
  gigMainTitle: 'Website',
  gigBasicTitle: 'Starter',
  gigBasicDescription: 'One site',
  gigCoverImage: 'cover.png',
  status: 'in progress',
  orderId: 'ord-1',
  invoiceId: 'inv-1',
  price: 50,
  quantity: 1,
  serviceFee: 2.75,
  dateOrdered: date,
  requirements: 'Include a contact form.',
  events: { placeOrder: date, requirements: date, orderStarted: date, orderDelivered: date },
};
const delivery = {
  message: 'Site ready',
  file: 'https://example.test/site.zip',
  fileType: 'zip',
  fileSize: 2048,
  fileName: 'site.zip',
};
const routerOptions = { v7_startTransition: true, v7_relativeSplatPath: true };
const openOrder = () =>
  render(
    <MemoryRouter initialEntries={['/orders/ord-1/activities']} future={routerOptions}>
      <Routes>
        <Route path="/orders/:orderId/activities" element={<Order />} />
      </Routes>
    </MemoryRouter>,
  );
const load = (data: IOrderDocument) =>
  boundary.query.mockReturnValue({ currentData: { order: data } });
const waitForContent = () => screen.findByText('Website', { selector: 'h4' });

beforeEach(() => {
  vi.clearAllMocks();
  boundary.socket = new EventEmitter();
  boundary.account = { username: 'Buyer', email: 'buyer@example.test' };
  boundary.extend.mockResolvedValue({});
  boundary.approve.mockResolvedValue({});
  boundary.reviews.mockReturnValue({ isSuccess: true, currentData: { reviews: [] } });
  load(order);
});

describe('order activity and delivery', () => {
  it('distinguishes pending fetches from orders which could not be loaded', () => {
    boundary.query.mockReturnValue({ isFetching: true });
    const first = openOrder();
    expect(screen.getByRole('status')).toHaveTextContent('Loading order…');
    first.unmount();
    boundary.query.mockReturnValue({});
    openOrder();
    expect(screen.getByRole('status')).toHaveTextContent('Could not load this order.');
  });

  it('shows the seller and requirements to the buyer and opens the order chat', async () => {
    openOrder();
    await waitForContent();
    expect(screen.getByText('Ordered from')).toBeVisible();
    expect(screen.getByText('Your delivery is now in the works')).toBeVisible();
    expect(screen.getByText(order.requirements!)).toBeVisible();
    fireEvent.click(screen.getByText('Go to Inbox'));
    expect(screen.getByRole('button', { name: 'Close order chat' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Close order chat' }));
    expect(screen.queryByRole('button', { name: 'Close order chat' })).not.toBeInTheDocument();
  });

  it('blocks actions for an order whose buyer and seller are the same account', async () => {
    load({ ...order, buyerEmail: ' Seller@Example.Test ' });
    openOrder();
    expect(await screen.findByText(/same account recorded as buyer and seller/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Deliver Now' })).not.toBeInTheDocument();
  });

  it('opens and closes the seller delivery and extension editors', async () => {
    boundary.account = { username: 'Seller', email: 'seller@example.test' };
    openOrder();
    await waitForContent();
    expect(screen.getByText('Ordered by')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Deliver Now' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close delivery editor' }));
    fireEvent.click(screen.getByText('Extend delivery date', { exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Close extension editor' }));
    expect(
      screen.queryByRole('button', { name: 'Close extension editor' }),
    ).not.toBeInTheDocument();
  });

  it('shows redelivery controls for a seller after delivery', () => {
    render(
      <DeliveryTimer
        order={{ ...order, delivered: true }}
        authUser={{ username: 'Seller' } as React.ComponentProps<typeof DeliveryTimer>['authUser']}
      />,
    );
    expect(screen.getByRole('button', { name: 'Deliver Again' })).toBeEnabled();
    expect(screen.queryByText('Extend delivery date')).not.toBeInTheDocument();
  });

  it('updates only the matching order from incoming socket notifications', async () => {
    const { unmount } = openOrder();
    await waitForContent();
    act(() =>
      boundary.socket.emit('order notification', {
        ...order,
        orderId: 'other-order',
        delivered: true,
      }),
    );
    expect(screen.queryByText('Your delivery is here!')).not.toBeInTheDocument();
    act(() =>
      boundary.socket.emit('order notification', {
        ...order,
        delivered: true,
        deliveredWork: [delivery],
      }),
    );
    expect(screen.getByText('Your delivery is here!')).toBeVisible();
    unmount();
    expect(boundary.socket.listenerCount('order notification')).toBe(0);
  });

  it('scrolls to delivered work when the buyer selects View Delivery', async () => {
    load({ ...order, delivered: true, deliveredWork: [delivery] });
    openOrder();
    await waitForContent();
    const deliveryRow = screen.getByText('Seller delivered your order').parentElement!
      .parentElement!.parentElement!;
    const scroll = vi.fn();
    Object.defineProperty(deliveryRow, 'scrollIntoView', { value: scroll, configurable: true });
    fireEvent.click(screen.getByRole('button', { name: 'View Delivery' }));
    expect(scroll).toHaveBeenCalledWith({ behavior: 'smooth' });
  });

  it.each([
    ['Yes, Approve extension', 'Approve'],
    ['No, Reject extension', 'Reject'],
  ])('passes the buyer action %s to the gateway', async (label, action) => {
    const proposed = {
      originalDate: date,
      newDate: '2026-12-06T12:00:00',
      days: 2,
      reason: 'Device testing',
    };
    load({ ...order, requestExtension: proposed });
    openOrder();
    fireEvent.click(await screen.findByRole('button', { name: label }));
    fireEvent.click(screen.getByRole('button', { name: action }));
    await waitFor(() =>
      expect(boundary.extend).toHaveBeenCalledWith({
        orderId: 'ord-1',
        type: action.toLowerCase(),
        body: expect.objectContaining(proposed),
      }),
    );
  });

  it('dismisses an extension confirmation without sending the decision', async () => {
    load({
      ...order,
      requestExtension: {
        originalDate: date,
        newDate: '2026-12-06T12:00:00',
        days: 2,
        reason: 'Device testing',
      },
    });
    openOrder();
    fireEvent.click(await screen.findByRole('button', { name: 'Yes, Approve extension' }));
    expect(screen.getByText('Approve Extension')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByText('Approve Extension')).toBeNull();
    expect(boundary.extend).not.toHaveBeenCalled();
  });

  it('shows an error if submitting the extension decision throws', async () => {
    boundary.extend.mockRejectedValueOnce(new Error('Submission interrupted'));
    load({
      ...order,
      requestExtension: {
        originalDate: date,
        newDate: '2026-12-06T12:00:00',
        days: 2,
        reason: 'Device testing',
      },
    });
    openOrder();
    fireEvent.click(await screen.findByRole('button', { name: 'Yes, Approve extension' }));
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(boundary.error).toHaveBeenCalledWith('Approve Extension error.'));
    expect(screen.getByRole('button', { name: 'Approve' })).toBeVisible();
    expect(boundary.success).not.toHaveBeenCalled();
  });

  it('shows the delivered archive and calculates the seller share on approval', async () => {
    const authUser = boundary.account as React.ComponentProps<
      typeof OrderContext.Provider
    >['value']['authUser'];
    render(
      <OrderContext.Provider
        value={{
          order: { ...order, delivered: true, deliveredWork: [delivery] },
          authUser,
          viewDeliveryBtnClicked: true,
        }}
      >
        <OrderDelivered />
      </OrderContext.Provider>,
    );
    expect(screen.getByText('Site ready')).toBeVisible();
    expect(screen.getByText(/2\.0 KB/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Yes, Approve delivery' }));
    const confirm = screen.getByRole('button', { name: 'Approve Final Delivery' });
    expect(confirm).toBeDefined();
    fireEvent.click(confirm!);
    await waitFor(() =>
      expect(boundary.approve).toHaveBeenCalledWith({
        orderId: 'ord-1',
        body: expect.objectContaining({
          totalEarnings: 40,
          buyerId: 'buyer-1',
          sellerId: 'seller-1',
        }),
      }),
    );
  });

  it('opens the buyer review editor after approval', async () => {
    load({ ...order, approved: true });
    openOrder();
    fireEvent.click(await screen.findByRole('button', { name: 'Leave a Review' }));
    expect(screen.getByRole('button', { name: 'buyer-review editor' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'buyer-review editor' }));
    expect(screen.queryByRole('button', { name: 'buyer-review editor' })).toBeNull();
  });
});

function activityContext(
  Component: typeof OrderReview | typeof OrderDelivered,
  username: string,
  patch: Partial<IOrderDocument> = {},
) {
  const authUser = { username } as React.ComponentProps<
    typeof OrderContext.Provider
  >['value']['authUser'];
  return render(
    <OrderContext.Provider value={{ order: { ...order, ...patch }, authUser }}>
      <Component />
    </OrderContext.Provider>,
  );
}

const buyerReview = {
  reviewType: 'buyer-review',
  review: 'Great work',
  rating: 5,
  createdAt: date,
};
const sellerReview = {
  reviewType: 'seller-review',
  review: 'Clear requirements',
  rating: 4,
  createdAt: date,
};

function expandActivity(label: string) {
  const toggle = screen.getByText(label).parentElement!.parentElement!.querySelector('svg')!;
  fireEvent.click(toggle);
}

describe('stored order reviews', () => {
  it('skips loading reviews until an order is available', () => {
    render(
      <OrderContext.Provider value={{}}>
        <OrderReview />
      </OrderContext.Provider>,
    );
    expect(boundary.reviews).toHaveBeenCalledWith('', { skip: true });
    expect(screen.queryByRole('button', { name: 'Leave a Review' })).toBeNull();
  });
  it.each([
    ['Buyer', 'You left a 5-star review', 'Seller gave you a 4-star review'],
    ['Seller', 'Buyer gave you a 5-star review', 'You left Buyer a 4-star review'],
  ])(
    'shows the correct authors and opens both saved reviews for %s',
    (username, buyerLabel, sellerLabel) => {
      boundary.reviews.mockReturnValue({
        isSuccess: true,
        currentData: { reviews: [buyerReview, sellerReview] },
      });
      activityContext(OrderReview, username, { approved: true });
      expect(screen.getByText(buyerLabel)).toBeVisible();
      expect(screen.getByText(sellerLabel)).toBeVisible();
      expect(screen.queryByRole('button', { name: 'Leave a Review' })).toBeNull();
      expandActivity(buyerLabel);
      expect(screen.getByText('Great work')).toBeVisible();
      expandActivity(sellerLabel);
      expect(screen.getByText('Clear requirements')).toBeVisible();
      expandActivity(buyerLabel);
      expect(screen.queryByText('Great work')).toBeNull();
    },
  );

  it('lets the seller review the buyer after the buyer has reviewed the seller', () => {
    boundary.reviews.mockReturnValue({ isSuccess: true, currentData: { reviews: [buyerReview] } });
    activityContext(OrderReview, 'Seller', { approved: true });
    expect(screen.getByText('Ready to review the buyer?')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Leave a Review' }));
    fireEvent.click(screen.getByRole('button', { name: 'seller-review editor' }));
    expect(screen.queryByRole('button', { name: 'seller-review editor' })).toBeNull();
  });

  it.each([
    [{ isLoading: true }, 'Loading order reviews…'],
    [{ isError: true }, 'Could not load order reviews.'],
  ])('renders the reviews state while the order data is incomplete (%j)', (query, message) => {
    boundary.reviews.mockReturnValue(query);
    activityContext(OrderReview, 'Buyer', { approved: true });
    expect(screen.getByText(message)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Leave a Review' })).toBeNull();
  });
});

describe('delivered order controls', () => {
  it('keeps the confirmation open if submitting delivery approval throws', async () => {
    boundary.approve.mockRejectedValueOnce(new Error('Submission interrupted'));
    activityContext(OrderDelivered, 'Buyer', { delivered: true, deliveredWork: [delivery] });
    fireEvent.click(screen.getByRole('button', { name: 'Yes, Approve delivery' }));
    fireEvent.click(screen.getByRole('button', { name: 'Approve Final Delivery' }));
    await waitFor(() =>
      expect(boundary.error).toHaveBeenCalledWith('Error approving gig delivery.'),
    );
    expect(screen.getByRole('button', { name: 'Approve Final Delivery' })).toBeVisible();
    expect(boundary.success).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    'downloads the seller attachment and reports failure (fails = %s)',
    async (fails) => {
      if (fails) boundary.file.mockRejectedValue(new Error('Unavailable'));
      else boundary.file.mockResolvedValue({ data: 'test file' });
      const createObjectURL = vi.fn().mockReturnValue('blob:delivery');
      vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL }));
      activityContext(OrderDelivered, 'Buyer', { delivered: true, deliveredWork: [delivery] });
      expandActivity('Seller delivered your order');
      fireEvent.click(screen.getByText('site.zip'));
      expect(boundary.file).toHaveBeenCalledWith(delivery.file);
      await waitFor(() => {
        if (fails) expect(boundary.error).toHaveBeenCalledWith('Error downloading file.');
        else expect(boundary.download).toHaveBeenCalledWith('blob:delivery', 'site.zip');
      });
    },
  );

  it('allows the buyer to contact the seller or cancel delivery approval', () => {
    activityContext(OrderDelivered, 'Buyer', { delivered: true, deliveredWork: [delivery] });
    fireEvent.click(screen.getByRole('link', { name: 'Go to Inbox' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close order chat' }));
    expect(screen.queryByRole('button', { name: 'Close order chat' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Yes, Approve delivery' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('button', { name: 'Approve Final Delivery' })).toBeNull();
    expect(boundary.approve).not.toHaveBeenCalled();
  });

  it('shows delivery history to the seller while the buyer approval is pending', () => {
    activityContext(OrderDelivered, 'Seller', {
      delivered: true,
      deliveredWork: [delivery, { ...delivery, fileName: 'revision.zip' }],
    });
    expect(screen.getByText('Waiting for order to be approved.')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Yes, Approve delivery' })).toBeNull();
    expandActivity('You delivered the order');
    expect(screen.getByText('Deliveries')).toBeVisible();
    expect(screen.getByText('revision.zip')).toBeVisible();
  });

  it('reports that an approved order is complete', () => {
    activityContext(OrderDelivered, 'Buyer', {
      delivered: true,
      approved: true,
      approvedAt: date,
      deliveredWork: [delivery],
    });
    expect(screen.getByText('Your order was completed')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Yes, Approve delivery' })).toBeNull();
  });
});
