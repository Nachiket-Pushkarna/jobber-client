import { filter, orderBy } from 'lodash';
import { FC, ReactElement, useEffect, useRef, useState } from 'react';
import { FaCheck, FaCheckDouble, FaCircle } from 'react-icons/fa';
import { LazyLoadImage } from 'react-lazy-load-image-component';
import { Location, NavigateFunction, useLocation, useNavigate, useParams } from 'react-router-dom';
import { TimeAgo } from 'src/shared/utils/timeago.utils';
import { isFetchBaseQueryError, lowerCase, showErrorToast } from 'src/shared/utils/utils.service';
import { socket, socketService } from 'src/sockets/socket.service';
import { RootState, useAppDispatch, useAppSelector } from 'src/store/store';
import { IMessageDocument } from '../../interfaces/chat.interface';
import { useGetConversationListQuery, useMarkMultipleMessagesAsReadMutation } from '../../services/chat.service';
import { chatListMessageReceived, chatListMessageUpdated } from '../../services/chat.utils';
import { updateNotification } from 'src/shared/header/reducers/notification.reducer';

interface ITypingPayload {
  conversationId: string;
  username: string;
  receiverUsername: string;
}

const ChatList: FC = (): ReactElement => {
  const authUser = useAppSelector((state: RootState) => state.authUser);
  const [selectedUser, setSelectedUser] = useState<IMessageDocument>();
  const conversationsListRef = useRef<IMessageDocument[]>([]);
  const [chatList, setChatList] = useState<IMessageDocument[]>([]);
  const [typingConversationIds, setTypingConversationIds] = useState<Set<string>>(() => new Set());
  const typingTimeoutsRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const { username, conversationId } = useParams<string>();
  const previousConversationIdRef = useRef<string | undefined>(conversationId);
  const navigate: NavigateFunction = useNavigate();
  const location: Location = useLocation();
  const dispatch = useAppDispatch();
  const authenticatedUsername = authUser.username ?? '';
  const { data, isSuccess, isFetching, isError, refetch } = useGetConversationListQuery(authenticatedUsername, {
    skip: !authenticatedUsername
  });
  const [markMultipleMessagesAsRead] = useMarkMultipleMessagesAsReadMutation();

  useEffect(() => {
    if (previousConversationIdRef.current && !conversationId && authenticatedUsername) {
      void refetch();
    }
    previousConversationIdRef.current = conversationId;
  }, [authenticatedUsername, conversationId, refetch]);

  useEffect(() => {
    if (!authenticatedUsername) {
      return;
    }
    const activeSocket = socket ?? socketService.setupSocketConnection();
    const registerUser = (): void => {
      activeSocket.emit('register user', authenticatedUsername);
    };
    activeSocket.on('connect', registerUser);
    if (activeSocket.connected) {
      registerUser();
    }
    return () => {
      activeSocket.off('connect', registerUser);
      activeSocket.emit('unregister user', authenticatedUsername);
    };
  }, [authenticatedUsername]);

  useEffect(() => {
    if (!authenticatedUsername) {
      return;
    }
    const activeSocket = socket ?? socketService.setupSocketConnection();
    const isTypingForCurrentUser = (payload: ITypingPayload): boolean =>
      lowerCase(payload.receiverUsername) === lowerCase(authenticatedUsername) &&
      lowerCase(payload.username) !== lowerCase(authenticatedUsername);

    const clearTypingState = (conversationId: string): void => {
      const timer = typingTimeoutsRef.current.get(conversationId);
      if (timer) {
        clearTimeout(timer);
        typingTimeoutsRef.current.delete(conversationId);
      }
      setTypingConversationIds((currentIds) => {
        const updatedIds = new Set(currentIds);
        updatedIds.delete(conversationId);
        return updatedIds;
      });
    };

    const handleTyping = (payload: ITypingPayload): void => {
      if (!isTypingForCurrentUser(payload) || !payload.conversationId) {
        return;
      }
      const previousTimer = typingTimeoutsRef.current.get(payload.conversationId);
      if (previousTimer) {
        clearTimeout(previousTimer);
      }
      setTypingConversationIds((currentIds) => new Set(currentIds).add(payload.conversationId));
      typingTimeoutsRef.current.set(
        payload.conversationId,
        setTimeout(() => clearTypingState(payload.conversationId), 1800)
      );
    };

    const handleStopTyping = (payload: ITypingPayload): void => {
      if (isTypingForCurrentUser(payload) && payload.conversationId) {
        clearTypingState(payload.conversationId);
      }
    };

    activeSocket.on('typing', handleTyping);
    activeSocket.on('stop typing', handleStopTyping);
    return () => {
      activeSocket.off('typing', handleTyping);
      activeSocket.off('stop typing', handleStopTyping);
      typingTimeoutsRef.current.forEach((timer) => clearTimeout(timer));
      typingTimeoutsRef.current.clear();
    };
  }, [authenticatedUsername]);

  const selectUserFromList = async (user: IMessageDocument): Promise<void> => {
    try {
      setSelectedUser(user);
      const pathList: string[] = location.pathname.split('/');
      pathList.splice(-2, 2);
      const locationPathname: string = !pathList.join('/') ? location.pathname : pathList.join('/');
      const chatUsername: string = (user.receiverUsername !== authUser?.username ? user.receiverUsername : user.senderUsername) as string;
      navigate(`${locationPathname}/${lowerCase(chatUsername)}/${user.conversationId}`);
      socket.emit('getLoggedInUsers', '');
      if (user.receiverUsername === authUser?.username && lowerCase(`${user.senderUsername}`) === username && !user.isRead) {
        const list: IMessageDocument[] = filter(
          chatList,
          (item: IMessageDocument) => !item.isRead && item.receiverUsername === authUser?.username
        );
        if (list.length > 0) {
          await markMultipleMessagesAsRead({
            receiverUsername: `${user.receiverUsername}`,
            senderUsername: `${user.senderUsername}`,
            messageId: `${user._id}`
          }).unwrap();
        }
      }
    } catch (error) {
      if (isFetchBaseQueryError(error)) {
        const { data } = error;
        const message = typeof data === 'object' && data !== null && 'message' in data ? data.message : undefined;
        showErrorToast(typeof message === 'string' ? message : 'Could not mark messages as read.');
      }
    }
  };

  useEffect(() => {
    if (isSuccess) {
      const conversations = Array.isArray(data?.conversations) ? data.conversations : [];
      const sortedConversations: IMessageDocument[] = orderBy(conversations, ['createdAt'], ['desc']) as IMessageDocument[];
      setChatList(sortedConversations);
      if (!sortedConversations.length) {
        dispatch(updateNotification({ hasUnreadMessage: false }));
      }
    }
  }, [isSuccess, username, data?.conversations, dispatch]);

  useEffect(() => {
    if (!authenticatedUsername) {
      return;
    }
    const removeReceivedListener = chatListMessageReceived(authenticatedUsername, chatList, conversationsListRef.current, dispatch, setChatList);
    const removeUpdatedListener = chatListMessageUpdated(authenticatedUsername, chatList, conversationsListRef.current, dispatch, setChatList);
    return () => {
      removeReceivedListener();
      removeUpdatedListener();
    };
  }, [authenticatedUsername, conversationId, chatList, dispatch]);

  return (
    <>
      <div className="flex h-full min-h-0 w-full flex-col">
        <div className="border-grey flex w-full shrink-0 items-center overflow-visible border-b px-5 py-3 text-base font-medium">
          <h2
            className="flex-none whitespace-nowrap text-sm md:text-base xl:text-lg"
            style={{ width: 'max-content', maxWidth: 'none', overflow: 'visible', textOverflow: 'clip' }}
          >
            All Conversations
          </h2>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto pb-14">
          {isError ? (
            <p role="alert" className="px-5 py-6 text-sm text-gray-600">
              Could not load conversations.{' '}
              <button type="button" className="text-sky-600 underline" onClick={() => void refetch()}>Try again</button>
            </p>
          ) : isFetching && chatList.length === 0 ? (
            <p role="status" className="px-5 py-6 text-sm text-gray-500">Loading conversations…</p>
          ) : null}
          {chatList.map((data: IMessageDocument, index: number) => (
            <div
              key={data.conversationId}
              onClick={() => selectUserFromList(data)}
              className={`flex w-full cursor-pointer items-center space-x-4 px-5 py-4 hover:bg-gray-50 ${index !== chatList.length - 1 ? 'border-grey border-b' : ''
                } ${!data.isRead ? 'bg-[#f5fbff]' : ''} ${data.conversationId === conversationId ? 'bg-[#f5fbff]' : ''}`}
            >
              <LazyLoadImage
                src={data.receiverUsername !== authUser?.username ? data.receiverPicture : data.senderPicture}
                alt="profile image"
                className="h-10 w-10 object-cover rounded-full"
                placeholderSrc="https://placehold.co/330x220?text=Profile+Image"
                effect="blur"
                wrapperClassName="h-10 w-10 object-cover rounded-full"
              />
              <div className="w-full text-sm dark:text-white">
                <div className="flex justify-between pb-1 font-bold text-[#777d74]">
                  <span className={`${selectedUser && !data.body ? 'flex items-center' : ''}`}>
                    {data.receiverUsername !== authUser?.username ? data.receiverUsername : data.senderUsername}
                  </span>
                  {data.createdAt && <span className="font-normal">{TimeAgo.transform(`${data.createdAt}`)}</span>}
                </div>
                <div className="flex justify-between text-[#777d74]">
                  <span>
                    {data.conversationId && typingConversationIds.has(data.conversationId) ? (
                      <span className="font-medium italic text-sky-500">Typing...</span>
                    ) : (
                      <>
                        {data.receiverUsername === authUser.username ? '' : 'Me: '}
                        {data.body}
                      </>
                    )}
                  </span>
                  {!data.isRead ? (
                    <>
                      {data.receiverUsername === authUser.username ? (
                        <FaCircle className="mt-2 text-sky-500" size={8} />
                      ) : (
                        <FaCheck className="mt-2" size={8} />
                      )}
                    </>
                  ) : (
                    <FaCheckDouble className="mt-2 text-sky-500" size={8} />
                  )}
                </div>
              </div>
            </div>
          ))}
          {isSuccess && chatList.length === 0 && <p className="px-5 py-6 text-sm text-gray-500">No conversations yet.</p>}
        </div>
      </div>
    </>
  );
};

export default ChatList;
