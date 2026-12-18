import { EventEmitter } from 'node:events';
import type { SetStateAction } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { IMessageDocument } from 'src/features/chat/interfaces/chat.interface';
import { chatListMessageReceived, chatListMessageUpdated, chatMessageReceived } from 'src/features/chat/services/chat.utils';
import { updateNotification } from 'src/shared/header/reducers/notification.reducer';

const events = vi.hoisted(() => ({ current: null as unknown as EventEmitter }));
vi.mock('src/sockets/socket.service', () => ({
  socket: undefined,
  socketService: { setupSocketConnection: () => events.current }
}));

const message = (id: string, conversationId = 'thread-1', overrides: Partial<IMessageDocument> = {}): IMessageDocument => ({
  _id: id, conversationId, senderUsername: 'Seller', receiverUsername: 'Buyer', body: id, isRead: false, ...overrides
});

describe('chat socket handlers', () => {
  afterEach(() => events.current?.removeAllListeners());

  it('keeps messages in the selected thread and deduplicates repeated socket deliveries', () => {
    events.current = new EventEmitter();
    let messages = [message('first')];
    const cleanup = chatMessageReceived('thread-1', (update: SetStateAction<IMessageDocument[]>) => {
      messages = typeof update === 'function' ? update(messages) : update;
    });

    events.current.emit('message received', message('foreign', 'thread-2'));
    events.current.emit('message received', message('first'));
    events.current.emit('message received', message('second'));
    expect(messages.map(({ _id }) => _id)).toEqual(['first', 'second']);
    cleanup();
    events.current.emit('message received', message('late'));
    expect(messages).toHaveLength(2);
  });

  it('updates the preview and unread badge for a new incoming message', () => {
    events.current = new EventEmitter();
    const prior = [message('unrelated', 'thread-2'), message('old')];
    const dispatch = vi.fn();
    const setList = vi.fn();
    const cleanup = chatListMessageReceived('Buyer', prior, [], dispatch, setList);
    const incoming = message('new');

    events.current.emit('message received', incoming);
    expect(setList).toHaveBeenCalledWith([incoming, prior[0]]);
    expect(dispatch).toHaveBeenCalledWith(updateNotification({ hasUnreadMessage: true }));
    expect(prior[1]._id).toBe('old');
    cleanup();
    expect(events.current.listenerCount('message received')).toBe(0);
  });

  it('inserts a new outgoing conversation and ignores events for other users', () => {
    events.current = new EventEmitter();
    const setList = vi.fn();
    const dispatch = vi.fn();
    const cleanup = chatListMessageReceived('Buyer', [], [], dispatch, setList);
    events.current.emit('message received', message('foreign', 'thread-2', { receiverUsername: 'Other' }));
    expect(setList).not.toHaveBeenCalled();

    const outgoing = message('own', 'thread-3', { senderUsername: 'buyer', receiverUsername: 'Seller' });
    events.current.emit('message received', outgoing);
    expect(setList).toHaveBeenCalledWith([outgoing]);
    expect(dispatch).not.toHaveBeenCalled();
    cleanup();
  });

  it('marks the current preview as read and clears the badge after the last unread message', () => {
    events.current = new EventEmitter();
    const dispatch = vi.fn();
    const setList = vi.fn();
    const item = message('first');
    const cleanup = chatListMessageUpdated('Buyer', [item], [], dispatch, setList);
    events.current.emit('message updated', { ...item, isRead: true });
    expect(setList).toHaveBeenCalledWith([{ ...item, isRead: true }]);
    expect(dispatch).toHaveBeenCalledWith(updateNotification({ hasUnreadMessage: false }));
    cleanup();
    expect(events.current.listenerCount('message updated')).toBe(0);
  });
});
