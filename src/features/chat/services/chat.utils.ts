import { AnyAction } from '@reduxjs/toolkit';
import { cloneDeep, filter, findIndex, remove } from 'lodash';
import { Dispatch, SetStateAction } from 'react';
import { updateNotification } from 'src/shared/header/reducers/notification.reducer';
import { lowerCase } from 'src/shared/utils/utils.service';
import { socket, socketService } from 'src/sockets/socket.service';

import { IMessageDocument } from '../interfaces/chat.interface';

export const chatMessageReceived = (
  conversationId: string,
  setChatMessagesData: Dispatch<SetStateAction<IMessageDocument[]>>
): (() => void) => {
  const activeSocket = socket ?? socketService.setupSocketConnection();
  const handleMessageReceived = (data: IMessageDocument): void => {
    if (data.conversationId !== conversationId) {
      return;
    }

    setChatMessagesData((currentMessages) =>
      currentMessages.some((message) => message._id === data._id) ? currentMessages : [...currentMessages, data]
    );
  };
  activeSocket.on('message received', handleMessageReceived);
  return () => activeSocket.off('message received', handleMessageReceived);
};

export const chatListMessageReceived = (
  username: string,
  chatList: IMessageDocument[],
  conversationListRef: IMessageDocument[],
  dispatch: Dispatch<AnyAction>,
  setChatList: Dispatch<SetStateAction<IMessageDocument[]>>
): (() => void) => {
  const activeSocket = socket ?? socketService.setupSocketConnection();
  const handleMessageReceived = (data: IMessageDocument): void => {
    conversationListRef = cloneDeep(chatList);
    if (
      lowerCase(`${data.receiverUsername}`) === lowerCase(`${username}`) ||
      lowerCase(`${data.senderUsername}`) === lowerCase(`${username}`)
    ) {
      const messageIndex = findIndex(chatList, ['conversationId', data.conversationId]);
      if (messageIndex > -1) {
        remove(conversationListRef, (chat: IMessageDocument) => chat.conversationId === data.conversationId);
      } else {
        remove(conversationListRef, (chat: IMessageDocument) => chat.receiverUsername === data.receiverUsername);
      }
      conversationListRef = [data, ...conversationListRef];
      if (lowerCase(`${data.receiverUsername}`) === lowerCase(`${username}`)) {
        const list: IMessageDocument[] = filter(
          conversationListRef,
          (item: IMessageDocument) => !item.isRead && item.receiverUsername === username
        );
        dispatch(updateNotification({ hasUnreadMessage: list.length > 0 }));
      }
      setChatList(conversationListRef);
    }
  };
  activeSocket.on('message received', handleMessageReceived);
  return () => activeSocket.off('message received', handleMessageReceived);
};

export const chatListMessageUpdated = (
  username: string,
  chatList: IMessageDocument[],
  conversationListRef: IMessageDocument[],
  dispatch: Dispatch<AnyAction>,
  setChatList: Dispatch<SetStateAction<IMessageDocument[]>>
): (() => void) => {
  const activeSocket = socket ?? socketService.setupSocketConnection();
  const handleMessageUpdated = (data: IMessageDocument): void => {
    conversationListRef = cloneDeep(chatList);
    if (
      lowerCase(`${data.receiverUsername}`) === lowerCase(`${username}`) ||
      lowerCase(`${data.senderUsername}`) === lowerCase(`${username}`)
    ) {
      const messageIndex = findIndex(chatList, ['conversationId', data.conversationId]);
      if (messageIndex > -1) {
        conversationListRef.splice(messageIndex, 1, data);
      }
      if (lowerCase(`${data.receiverUsername}`) === lowerCase(`${username}`)) {
        const list: IMessageDocument[] = filter(
          conversationListRef,
          (item: IMessageDocument) => !item.isRead && item.receiverUsername === username
        );
        dispatch(updateNotification({ hasUnreadMessage: list.length > 0 }));
      }
      setChatList(conversationListRef);
    }
  };
  activeSocket.on('message updated', handleMessageUpdated);
  return () => activeSocket.off('message updated', handleMessageUpdated);
};
