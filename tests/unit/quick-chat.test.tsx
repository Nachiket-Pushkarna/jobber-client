import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ChatBox from 'src/features/chat/components/chatbox/ChatBox';
import ChatBoxSkeleton from 'src/features/chat/components/chatbox/ChatBoxSkeleton';
import type { IMessageDocument } from 'src/features/chat/interfaces/chat.interface';
import type { RootState } from 'src/store/store';

const boundary = vi.hoisted(() => ({
  username: 'Buyer',
  conversation: {} as {
    isSuccess?: boolean;
    data?: { conversations?: { conversationId: string }[] };
  },
  history: {} as { isSuccess?: boolean; data?: { messages: IMessageDocument[] } },
  refetch: vi.fn(),
  save: vi.fn(),
  result: vi.fn(),
  error: vi.fn(),
}));

vi.mock('src/store/store', () => ({
  useAppSelector: (select: (state: { authUser: RootState['authUser'] }) => unknown) =>
    select({ authUser: { username: boundary.username } }),
}));

vi.mock('src/features/chat/services/chat.service', () => ({
  useGetConversationQuery: () => ({ ...boundary.conversation, refetch: boundary.refetch }),
  useGetMessagesQuery: () => boundary.history,
  useSaveChatMessageMutation: () => [boundary.save],
}));

vi.mock('src/shared/utils/utils.service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('src/shared/utils/utils.service')>()),
  generateRandomNumber: () => 123456789012345,
  showErrorToast: boundary.error,
}));

const seller = {
  _id: 'seller-1',
  username: 'Avi Rawat',
  profilePicture: 'seller.png',
  responseTime: 1,
};
const buyer = { _id: 'buyer-1', username: 'Buyer', profilePicture: 'buyer.png' };

function open() {
  const onClose = vi.fn();
  const view = render(<ChatBox seller={seller} buyer={buyer} gigId="gig-1" onClose={onClose} />);
  return { ...view, onClose, input: screen.getByPlaceholderText('Enter your message...') };
}

function submit(input: HTMLElement, body: string) {
  fireEvent.change(input, { target: { value: body } });
  fireEvent.click(screen.getByRole('button'));
}

beforeEach(() => {
  vi.resetAllMocks();
  boundary.username = buyer.username;
  boundary.conversation = {
    isSuccess: true,
    data: { conversations: [{ conversationId: 'thread-1' }] },
  };
  boundary.history = { isSuccess: true, data: { messages: [] } };
  boundary.save.mockReturnValue({ unwrap: boundary.result });
  boundary.result.mockResolvedValue({ conversationId: 'thread-1' });
});

describe('quick chat from a gig', () => {
  it('renders alternate incoming and outgoing placeholders in the loading skeleton', () => {
    const { container } = render(<ChatBoxSkeleton />);
    const bubbles = container.querySelectorAll('p');
    expect(bubbles).toHaveLength(10);
    expect(bubbles[0].parentElement).not.toHaveClass('self-end');
    expect(bubbles[1].parentElement).toHaveClass('self-end');
  });
  it.each([false, true])(
    'sends as the signed-in participant and clears the draft (seller = %s)',
    async (asSeller) => {
      const sender = asSeller ? seller : buyer;
      const receiver = asSeller ? buyer : seller;
      boundary.username = sender.username;
      const { input } = open();
      expect(screen.getByText(receiver.username)).toBeVisible();
      expect(screen.getByText('Avg. response time: 1 hour')).toBeVisible();
      submit(input, 'Can we discuss the deadline?');
      await waitFor(() => expect(input).toHaveValue(''));
      expect(boundary.save).toHaveBeenCalledWith({
        conversationId: 'thread-1',
        hasConversationId: true,
        body: 'Can we discuss the deadline?',
        gigId: 'gig-1',
        sellerId: 'seller-1',
        buyerId: 'buyer-1',
        senderUsername: sender.username,
        senderPicture: sender.profilePicture,
        receiverUsername: receiver.username,
        receiverPicture: receiver.profilePicture,
        isRead: false,
        hasOffer: false,
      });
      expect(boundary.refetch).not.toHaveBeenCalled();
    },
  );

  it('looks up a conversation before sending when the initial query is unresolved', async () => {
    boundary.conversation = {};
    boundary.refetch.mockResolvedValue({
      data: { conversations: [{ conversationId: 'late-thread' }] },
    });
    const { input } = open();
    submit(input, 'Hello again');
    await waitFor(() =>
      expect(boundary.save).toHaveBeenCalledWith(
        expect.objectContaining({
          conversationId: 'late-thread',
          hasConversationId: true,
          body: 'Hello again',
        }),
      ),
    );
  });

  it('sends a first message with a new conversation ID when the server has no existing conversation', async () => {
    boundary.conversation = { isSuccess: true, data: { conversations: [] } };
    const { input } = open();
    submit(input, 'First message');
    await waitFor(() => expect(input).toHaveValue(''));
    expect(boundary.save).toHaveBeenCalledWith(
      expect.objectContaining({
        conversationId: '123456789012345',
        hasConversationId: false,
      }),
    );
  });

  it('leaves the draft intact when the conversation lookup fails', async () => {
    boundary.conversation = {};
    boundary.refetch.mockResolvedValue({});
    const { input } = open();
    submit(input, 'Keep this');
    await waitFor(() =>
      expect(boundary.error).toHaveBeenCalledWith(
        'Could not load the conversation. Please try again.',
      ),
    );
    expect(boundary.save).not.toHaveBeenCalled();
    expect(input).toHaveValue('Keep this');
  });

  it('preserves a failed message for retry and ignores empty submissions', async () => {
    boundary.result.mockRejectedValue(new Error('Request failed'));
    const { input } = open();
    submit(input, '');
    expect(boundary.save).not.toHaveBeenCalled();
    submit(input, 'Retry me');
    await waitFor(() => expect(boundary.error).toHaveBeenCalledWith('Error sending message.'));
    expect(input).toHaveValue('Retry me');
  });

  it('displays both participants’ message history and closes the panel', () => {
    boundary.history = {
      isSuccess: true,
      data: {
        messages: [
          { senderUsername: buyer.username, body: 'How soon can you deliver?' },
          { senderUsername: seller.username, body: 'Friday works.' },
        ],
      },
    };
    const { onClose } = open();
    expect(screen.getByText('How soon can you deliver?')).toBeVisible();
    expect(screen.getByText('Friday works.')).toBeVisible();
    const closeIcon = screen.getByText(seller.username).parentElement?.querySelector('svg');
    expect(closeIcon).not.toBeNull();
    fireEvent.click(closeIcon!);
    expect(onClose).toHaveBeenCalledOnce();
  });
});
