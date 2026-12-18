import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Chat from 'src/features/chat/Chat';
import { addAuthUser } from 'src/features/auth/reducers/auth.reducer';
import { mockApi, jsonResponse, renderIntegration } from './testHarness';

const socketMock = vi.hoisted(() => ({
  connected: true,
  on: vi.fn(),
  off: vi.fn(),
  emit: vi.fn()
}));

vi.mock('src/sockets/socket.service', () => ({
  socket: socketMock,
  socketService: { setupSocketConnection: () => socketMock }
}));

const buyer = {
  id: 42,
  username: 'Nachiket22',
  email: 'nachiket@example.test',
  emailVerified: 1,
  profilePicture: 'https://example.test/buyer.jpg',
  country: 'India'
};

const initialMessage = {
  _id: 'message-1',
  conversationId: 'conversation-1',
  hasConversationId: true,
  senderUsername: 'Avi Rawat',
  senderPicture: 'https://example.test/avi.jpg',
  receiverUsername: 'Nachiket22',
  receiverPicture: buyer.profilePicture,
  buyerId: 'buyer-42',
  sellerId: 'seller-42',
  gigId: 'gig-99',
  body: 'Hello, I can help with your site.',
  isRead: true,
  hasOffer: false,
  createdAt: '2026-12-03T10:00:00.000Z'
};

describe('chat user journey integration', () => {
  beforeEach(() => {
    socketMock.on.mockClear();
    socketMock.off.mockClear();
    socketMock.emit.mockClear();
  });

  it('loads the conversation, emits typing events, posts a message, and displays the saved response', async () => {
    const messages = [initialMessage];
    const requests = mockApi(async (request) => {
      const url = new URL(request.url);
      if (request.method === 'GET' && url.pathname.endsWith('/message/conversations/Nachiket22')) {
        return jsonResponse({ conversations: [messages[messages.length - 1]] });
      }
      if (request.method === 'GET' && url.pathname.endsWith('/message/conversation-1')) {
        return jsonResponse({ messages });
      }
      if (request.method === 'GET' && url.pathname.includes('/gig/')) {
        return jsonResponse({ gig: { _id: 'gig-99', id: 'gig-99', title: 'React Landing Page' } });
      }
      if (request.method === 'POST' && url.pathname.endsWith('/message')) {
        const body = await request.clone().json();
        const savedMessage = { ...body, _id: 'message-2', createdAt: '2026-12-03T11:00:00.000Z' };
        messages.push(savedMessage);
        return jsonResponse({ messageData: savedMessage });
      }
      return jsonResponse({ message: `Unexpected request: ${request.method} ${url.pathname}` }, 404);
    });
    const { store } = renderIntegration(
      <Routes>
        <Route path="/inbox/:username/:conversationId" element={<Chat />} />
      </Routes>,
      { route: '/inbox/avi-rawat/conversation-1' }
    );
    store.dispatch(addAuthUser({ authInfo: buyer }));
    const user = userEvent.setup();

    expect((await screen.findAllByText('Hello, I can help with your site.')).length).toBe(2);
    const messageInput = screen.getByPlaceholderText('Enter your message...');
    await user.type(messageInput, 'Thanks, please start with mobile layout.');
    expect(socketMock.emit).toHaveBeenCalledWith('typing', {
      conversationId: 'conversation-1',
      username: 'Nachiket22',
      receiverUsername: 'Avi Rawat'
    });
    await user.keyboard('{Enter}');

    await waitFor(() => expect(requests.some((request) => request.method === 'POST')).toBe(true));
    expect((await screen.findAllByText('Thanks, please start with mobile layout.')).length).toBeGreaterThan(0);
    const sent = requests.find((request) => request.method === 'POST');
    expect(sent).toBeDefined();
    expect(await sent!.clone().json()).toMatchObject({
      conversationId: 'conversation-1',
      senderUsername: 'Nachiket22',
      receiverUsername: 'Avi Rawat',
      body: 'Thanks, please start with mobile layout.',
      hasOffer: false
    });
  });
});
