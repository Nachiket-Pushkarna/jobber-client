import { EventEmitter } from 'node:events';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { MemoryRouter, Route, Routes, useParams, useSearchParams } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import Chat from 'src/features/chat/Chat';
import ChatList from 'src/features/chat/components/chatlist/ChatList';
import ChatOffer from 'src/features/chat/components/chatwindow/ChatOffer';
import ChatWindow from 'src/features/chat/components/chatwindow/ChatWindow';
import type { IMessageDocument } from 'src/features/chat/interfaces/chat.interface';

const boundary = vi.hoisted(() => ({
  socket: null as unknown as EventEmitter & { connected: boolean },
  dispatch: vi.fn(),
  inboxQuery: vi.fn(),
  threadQuery: vi.fn(),
  markRead: vi.fn(),
  saveMessage: vi.fn(),
  updateOffer: vi.fn(),
  refetch: vi.fn(),
  errorToast: vi.fn(),
  username: 'Buyer',
  sellerId: ''
}));

vi.mock('src/sockets/socket.service', () => ({
  get socket() { return boundary.socket; },
  socketService: { setupSocketConnection: () => boundary.socket }
}));
vi.mock('src/store/store', () => ({
  useAppDispatch: () => boundary.dispatch,
  useAppSelector: (selector: (state: unknown) => unknown) => selector({
    authUser: { username: boundary.username, profilePicture: 'buyer.png' }, seller: { _id: boundary.sellerId }
  })
}));
vi.mock('src/features/chat/services/chat.service', () => ({
  useGetConversationListQuery: (...args: unknown[]) => boundary.inboxQuery(...args),
  useGetUserMessagesQuery: (...args: unknown[]) => boundary.threadQuery(...args),
  useMarkMultipleMessagesAsReadMutation: () => [boundary.markRead],
  useSaveChatMessageMutation: () => [boundary.saveMessage],
  useUpdateOfferMutation: () => [boundary.updateOffer]
}));
vi.mock('src/features/gigs/services/gigs.service', () => ({ useGetGigByIdQuery: () => ({}) }));
vi.mock('src/shared/utils/utils.service', async (importOriginal) => ({
  ...await importOriginal<typeof import('src/shared/utils/utils.service')>(),
  showErrorToast: boundary.errorToast
}));
vi.mock('react-lazy-load-image-component', () => ({
  LazyLoadImage: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />
}));

const historyMessage: IMessageDocument = {
  _id: 'message-1', conversationId: 'conversation-1', gigId: 'gig-1', sellerId: 'seller-1', buyerId: 'buyer-1',
  senderUsername: 'Seller', receiverUsername: 'Buyer', senderPicture: 'seller.png', receiverPicture: 'buyer.png',
  body: 'Existing message', createdAt: '2026-12-04T12:00:00Z', isRead: false, hasOffer: false
};
const offerMessage: IMessageDocument = {
  ...historyMessage,
  hasOffer: true,
  offer: {
    gigTitle: 'Custom website', description: 'One landing page', price: 50, deliveryInDays: 2,
    oldDeliveryDate: '2026-12-04T12:00:00Z', newDeliveryDate: '2026-12-04T12:00:00Z', accepted: false, cancelled: false
  }
};
const typing = { conversationId: 'conversation-1', username: 'Seller', receiverUsername: 'Buyer' };
const routerOptions = { v7_startTransition: true, v7_relativeSplatPath: true };
const ConversationLocation = () => <p>Conversation {useParams().conversationId}</p>;

const renderInbox = (element = <ChatList />) => render(
  <MemoryRouter initialEntries={['/inbox']} future={routerOptions}>
    <Routes>
      <Route path="/inbox" element={element} />
      <Route path="/inbox/:username/:conversationId" element={<ConversationLocation />} />
    </Routes>
  </MemoryRouter>
);

const renderWindow = (initialMessages = [historyMessage]) => {
  const WindowHarness = () => {
    const [messages, setMessages] = useState(initialMessages);
    return <ChatWindow chatMessages={messages} setChatMessages={setMessages} />;
  };
  return render(
    <MemoryRouter initialEntries={['/inbox/seller/conversation-1']} future={routerOptions}>
      <Routes>
        <Route path="/inbox/:username/:conversationId" element={<WindowHarness />} />
        <Route path="/inbox" element={<h1>Inbox is open</h1>} />
      </Routes>
    </MemoryRouter>
  );
};

const renderOffer = (message = offerMessage) => {
  const CheckoutRoute = () => {
    const [params] = useSearchParams();
    const offer = JSON.parse(params.get('offer') ?? '{}');
    return <h1>Checkout for {offer.gigTitle}</h1>;
  };
  return render(
    <MemoryRouter future={routerOptions}>
      <Routes>
        <Route path="/" element={<ChatOffer message={message} />} />
        <Route path="/gig/checkout/:gigId" element={<CheckoutRoute />} />
      </Routes>
    </MemoryRouter>
  );
};

beforeEach(() => {
  vi.clearAllMocks();
  boundary.username = 'Buyer';
  boundary.sellerId = '';
  boundary.socket = Object.assign(new EventEmitter(), { connected: true });
  boundary.inboxQuery.mockReturnValue({ data: { conversations: [historyMessage] }, isSuccess: true, refetch: boundary.refetch });
  boundary.threadQuery.mockReturnValue({});
  boundary.updateOffer.mockReturnValue({ unwrap: async () => ({}) });
  boundary.saveMessage.mockImplementation((message: IMessageDocument) => ({
    unwrap: async () => ({ messageData: { ...message, _id: 'message-2' } })
  }));
});

describe('inbox and conversation components', () => {
  it('loads the newest conversation first and opens the selected thread', async () => {
    const newer = { ...historyMessage, conversationId: 'conversation-2', senderUsername: 'Other Seller', body: 'Newer message', createdAt: '2026-12-05T12:00:00Z' };
    boundary.inboxQuery.mockReturnValue({ data: { conversations: [historyMessage, newer] }, isSuccess: true, refetch: boundary.refetch });
    renderInbox();
    const previews = screen.getAllByText(/(Existing|Newer) message/);
    expect(previews.map((item) => item.textContent)).toEqual(['Newer message', 'Existing message']);
    await userEvent.setup().click(screen.getByText('Existing message'));
    expect(await screen.findByText('Conversation conversation-1')).toBeVisible();
  });

  it('shows typing at inbox level for the recipient and clears it after the timer', () => {
    vi.useFakeTimers();
    const { unmount } = renderInbox();
    act(() => boundary.socket.emit('typing', { ...typing, receiverUsername: 'Another Buyer' }));
    expect(screen.queryByText('Typing...')).not.toBeInTheDocument();
    act(() => boundary.socket.emit('typing', typing));
    expect(screen.getByText('Typing...')).toBeVisible();
    act(() => vi.advanceTimersByTime(1800));
    expect(screen.queryByText('Typing...')).not.toBeInTheDocument();
    expect(screen.getByText('Existing message')).toBeVisible();
    unmount();
    expect(boundary.socket.listenerCount('typing')).toBe(0);
  });

  it('keeps an empty inbox usable and skips the history query without a thread', () => {
    boundary.inboxQuery.mockReturnValue({ data: { conversations: [] }, isSuccess: true, refetch: boundary.refetch });
    renderInbox(<Chat />);
    expect(screen.getByRole('heading', { name: 'All Conversations' })).toBeVisible();
    expect(screen.getByText('No conversations yet.')).toBeVisible();
    expect(boundary.threadQuery).toHaveBeenCalledWith('', expect.objectContaining({ skip: true }));
  });

  it('loads an inbox conversation, receives a live message and refreshes previews when going back', async () => {
    const thread = { currentData: { messages: [historyMessage] } };
    boundary.threadQuery.mockImplementation((id) => (id ? thread : {}));
    render(<MemoryRouter initialEntries={['/inbox/seller/conversation-1']} future={routerOptions}>
      <Routes><Route path="/inbox/:username?/:conversationId?" element={<Chat />} /></Routes>
    </MemoryRouter>);
    expect(screen.getByRole('textbox')).toBeVisible();
    expect(boundary.threadQuery).toHaveBeenCalledWith('conversation-1', expect.objectContaining({ skip: false }));
    act(() => boundary.socket.emit('message received', { ...historyMessage, _id: 'live-message', body: 'Live conversation update' }));
    expect(screen.getAllByText('Live conversation update').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Back to conversations' }));
    expect(screen.getByText('Select a user to chat with.')).toBeVisible();
    expect(boundary.refetch).toHaveBeenCalledOnce();
  });

  it('registers the signed-in user on reconnect and unregisters with the last open thread on unmount', () => {
    vi.useFakeTimers();
    const emit = vi.spyOn(boundary.socket, 'emit');
    boundary.socket.connected = false;
    const { unmount } = renderInbox();
    act(() => boundary.socket.emit('connect'));
    expect(emit).toHaveBeenCalledWith('register user', 'Buyer');
    act(() => boundary.socket.emit('typing', typing));
    act(() => boundary.socket.emit('typing', typing));
    expect(screen.getByText('Typing...')).toBeVisible();
    act(() => boundary.socket.emit('stop typing', typing));
    expect(screen.queryByText('Typing...')).toBeNull();
    act(() => boundary.socket.emit('typing', typing));
    unmount();
    expect(emit).toHaveBeenCalledWith('unregister user', 'Buyer');
    expect(boundary.socket.listenerCount('connect')).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not register a socket user when the session has no username', () => {
    boundary.username = '';
    const emit = vi.spyOn(boundary.socket, 'emit');
    renderInbox();
    expect(boundary.inboxQuery).toHaveBeenCalledWith('', { skip: true });
    expect(emit).not.toHaveBeenCalledWith('register user', expect.anything());
    expect(boundary.socket.listenerCount('typing')).toBe(0);
  });

  it.each([
    [{ message: 'Gateway rejected the update.' }, 'Gateway rejected the update.'],
    [null, 'Could not mark messages as read.']
  ])('reports a rejected read update with response data %j', async (data, expectedMessage) => {
    boundary.markRead.mockReturnValue({
      unwrap: async () => { throw { status: 403, data }; }
    });
    render(
      <MemoryRouter initialEntries={['/inbox/seller/conversation-1']} future={routerOptions}>
        <Routes><Route path="/inbox/:username/:conversationId" element={<ChatList />} /></Routes>
      </MemoryRouter>
    );
    await userEvent.setup().click(screen.getByText('Existing message'));
    expect(boundary.errorToast).toHaveBeenCalledExactlyOnceWith(expectedMessage);
  });

  it('submits the right receiver and renders a newly saved message with a missing timestamp', async () => {
    renderWindow();
    await userEvent.setup().type(screen.getByRole('textbox'), 'Hello from buyer{Enter}');
    expect(await screen.findByText('Hello from buyer')).toBeVisible();
    expect(boundary.saveMessage).toHaveBeenCalledWith(expect.objectContaining({
      body: 'Hello from buyer', conversationId: 'conversation-1',
      senderUsername: 'Buyer', receiverUsername: 'Seller', receiverPicture: 'seller.png'
    }));
    expect(screen.getByRole('textbox')).toHaveValue('');
  });

  it('shows and clears the remote typing indicator for the active conversation', () => {
    renderWindow();
    act(() => boundary.socket.emit('typing', { ...typing, conversationId: 'foreign' }));
    expect(screen.queryByText('is typing')).not.toBeInTheDocument();
    act(() => boundary.socket.emit('typing', typing));
    expect(screen.getByText('is typing')).toBeVisible();
    act(() => boundary.socket.emit('stop typing', typing));
    expect(screen.queryByText('is typing')).not.toBeInTheDocument();
  });

  it('updates presence on render and expires a renewed typing indicator from the latest event', () => {
    vi.useFakeTimers();
    renderWindow();
    act(() => boundary.socket.emit('online', ['Seller']));
    act(() => boundary.socket.emit('typing', typing));
    act(() => vi.advanceTimersByTime(1000));
    act(() => boundary.socket.emit('typing', typing));
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByText('is typing')).toBeVisible();
    act(() => vi.advanceTimersByTime(600));
    expect(screen.queryByText('is typing')).toBeNull();
    expect(screen.getByText('Online')).toBeVisible();
  });

  it('ignores blank submissions and explains a conversation with missing recipient data', () => {
    renderWindow([]);
    const draft = screen.getByRole('textbox');
    fireEvent.submit(draft.closest('form')!);
    expect(boundary.errorToast).not.toHaveBeenCalled();
    fireEvent.change(draft, { target: { value: 'Hi there' } });
    fireEvent.submit(draft.closest('form')!);
    expect(boundary.errorToast).toHaveBeenCalledWith(expect.stringContaining('Could not identify the other person'));
    expect(boundary.saveMessage).not.toHaveBeenCalled();
  });

  it('avoids inserting a duplicate when the mutation returns an existing message ID', async () => {
    boundary.saveMessage.mockReturnValue({ unwrap: async () => ({ messageData: historyMessage }) });
    renderWindow();
    const draft = screen.getByRole('textbox');
    fireEvent.change(draft, { target: { value: 'Existing message' } });
    fireEvent.submit(draft.closest('form')!);
    await waitFor(() => expect(draft).toHaveValue(''));
    expect(screen.getAllByText('Existing message')).toHaveLength(1);
  });

  it('reports a failed send without appending the rejected message', async () => {
    boundary.saveMessage.mockReturnValue({ unwrap: async () => { throw new Error('HTTP error'); } });
    renderWindow();
    const draft = screen.getByRole('textbox');
    fireEvent.change(draft, { target: { value: 'Rejected message' } });
    fireEvent.submit(draft.closest('form')!);
    await waitFor(() => expect(boundary.errorToast).toHaveBeenCalledWith('Error sending message.'));
    expect(screen.queryByText('Rejected message')).toBeNull();
  });

  it.each([
    ['work.zip', 'application/zip', '', '1 file sent'],
    ['screenshot.png', 'image/png', 'A progress screenshot', 'A progress screenshot']
  ])('uploads %s from the conversation composer', async (filename, type, caption, body) => {
    vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL: vi.fn().mockReturnValue('blob:attachment') }));
    const { container } = renderWindow();
    const picker = container.querySelector<HTMLInputElement>('input[type=file]')!;
    const openPicker = vi.spyOn(picker, 'click');
    fireEvent.click(picker.parentElement!.querySelector('svg')!);
    expect(openPicker).toHaveBeenCalled();
    fireEvent.change(picker, { target: { files: [new File(['work'], filename, { type })] } });
    if (type === 'image/png') expect(container.querySelector('img[src="blob:attachment"]')).not.toBeNull();
    else expect(screen.getByText(filename)).toBeVisible();
    const draft = screen.getByRole('textbox');
    fireEvent.change(draft, { target: { value: caption } });
    fireEvent.submit(draft.closest('form')!);
    expect(screen.getByText('Uploading...')).toBeVisible();
    await waitFor(() => expect(boundary.saveMessage).toHaveBeenCalledWith(expect.objectContaining({
      file: 'data:' + type + ';base64,d29yaw==', fileSize: '4', body, fileName: filename
    })));
    expect(await screen.findByText(body)).toBeVisible();
  });

  it('sets up the seller’s custom offer dialog and closes it without posting', () => {
    boundary.username = 'Seller';
    boundary.sellerId = 'seller-1';
    renderWindow();
    fireEvent.click(screen.getByRole('button', { name: 'Add Offer' }));
    const header = screen.getByRole('heading', { name: 'Create Custom Offer' });
    fireEvent.click(within(header.parentElement!).getByRole('button'));
    expect(screen.queryByRole('heading', { name: 'Create Custom Offer' })).toBeNull();
    expect(boundary.saveMessage).not.toHaveBeenCalled();
  });

  it('emits stop typing after inactivity and returns to the inbox with the back button', () => {
    vi.useFakeTimers();
    const emit = vi.spyOn(boundary.socket, 'emit');
    renderWindow();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Hello' } });
    const payload = { conversationId: 'conversation-1', username: 'Buyer', receiverUsername: 'Seller' };
    expect(emit).toHaveBeenCalledWith('typing', payload);
    act(() => vi.advanceTimersByTime(900));
    expect(emit).toHaveBeenCalledWith('stop typing', payload);
    fireEvent.click(screen.getByRole('button', { name: 'Back to conversations' }));
    expect(screen.getByRole('heading', { name: 'Inbox is open' })).toBeVisible();
  });

  it('stops typing when a draft is cleared and removes pending remote typing timers on unmount', () => {
    vi.useFakeTimers();
    const emit = vi.spyOn(boundary.socket, 'emit');
    const { unmount } = renderWindow();
    const draft = screen.getByRole('textbox');
    fireEvent.change(draft, { target: { value: 'Hello' } });
    emit.mockClear();
    fireEvent.change(draft, { target: { value: '' } });
    expect(emit).toHaveBeenCalledWith('stop typing', { conversationId: 'conversation-1', username: 'Buyer', receiverUsername: 'Seller' });
    expect(emit).not.toHaveBeenCalledWith('typing', expect.anything());
    act(() => boundary.socket.emit('typing', typing));
    expect(screen.getByText('is typing')).toBeVisible();
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    expect(emit).toHaveBeenCalledWith('leave conversation', 'conversation-1');
  });

  it('removes a selected attachment and restores the ordinary message composer', () => {
    vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL: vi.fn().mockReturnValue('blob:attachment') }));
    const { container } = renderWindow();
    fireEvent.change(container.querySelector<HTMLInputElement>('input[type=file]')!, {
      target: { files: [new File(['work'], 'work.zip', { type: 'application/zip' })] }
    });
    const preview = screen.getByText('work.zip').parentElement!.parentElement!;
    fireEvent.click(preview.querySelector('svg:last-child')!);
    expect(screen.queryByText('work.zip')).toBeNull();
    expect(container.querySelector('input[type=file]')).not.toBeNull();
    expect(boundary.saveMessage).not.toHaveBeenCalled();
  });

  it('lets the recipient accept the offer and carries the offer through to checkout', async () => {
    renderOffer();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Accept Offer' }));
    expect(await screen.findByRole('heading', { name: 'Checkout for Custom website' })).toBeVisible();
    expect(boundary.updateOffer).toHaveBeenCalledWith({ messageId: 'message-1', type: 'accepted' });
  });

  it('only shows the seller their own cancel action and disables an already accepted offer', () => {
    boundary.username = 'Seller';
    const { container } = renderOffer({ ...offerMessage, offer: { ...offerMessage.offer!, accepted: true } });
    expect(within(container).queryByRole('button', { name: 'Accept Offer' })).not.toBeInTheDocument();
    expect(within(container).getByRole('button', { name: 'Cancel Offer' })).toBeDisabled();
  });

  it.each([false, true])('submits an offer cancellation without navigating to checkout (fails = %s)', async (fails) => {
    boundary.username = 'Seller';
    if (fails) boundary.updateOffer.mockReturnValue({ unwrap: async () => { throw new Error('Unavailable'); } });
    renderOffer();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Cancel Offer' }));
    expect(boundary.updateOffer).toHaveBeenCalledWith({ messageId: 'message-1', type: 'cancelled' });
    expect(screen.queryByRole('heading', { name: /Checkout for/ })).toBeNull();
    if (fails) expect(boundary.errorToast).toHaveBeenCalledWith('Error updating buyer offer.');
  });
});
