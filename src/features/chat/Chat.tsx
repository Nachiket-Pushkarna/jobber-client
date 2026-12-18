import { FC, ReactElement, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import ChatList from './components/chatlist/ChatList';
import { useGetUserMessagesQuery } from './services/chat.service';
import { chatMessageReceived } from './services/chat.utils';
import ChatWindow from './components/chatwindow/ChatWindow';
import { IMessageDocument } from './interfaces/chat.interface';

const Chat: FC = (): ReactElement => {
  const { conversationId } = useParams<string>();
  const [chatMessagesData, setChatMessagesData] = useState<IMessageDocument[]>([]);
  const { currentData, isFetching, isError, refetch } = useGetUserMessagesQuery(conversationId ?? '', {
    skip: !conversationId,
    refetchOnMountOrArgChange: true
  });
  const activeMessages = useMemo(
    () => chatMessagesData.filter((message) => message.conversationId === conversationId),
    [chatMessagesData, conversationId]
  );

  useEffect(() => {
    if (currentData) {
      setChatMessagesData(Array.isArray(currentData.messages) ? currentData.messages : []);
    }
  }, [currentData]);

  useEffect(() => {
    if (!conversationId) {
      return;
    }
    return chatMessageReceived(`${conversationId}`, setChatMessagesData);
  }, [conversationId]);

  return (
    <div className="border-grey flex h-[calc(100dvh-6rem)] min-h-[20rem] w-full flex-nowrap overflow-hidden border-x-0 border-y md:h-[calc(100dvh-7rem)] xl:container xl:mx-auto xl:my-5 xl:h-[calc(100dvh-9rem)] xl:min-h-[24rem] xl:border">
      <div
        className={`${conversationId ? 'hidden xl:flex' : 'flex'} xl:border-grey relative h-full min-h-0 w-full overflow-hidden xl:w-1/3 xl:border-r`}
      >
        <ChatList />
      </div>

      <div
        className={`${conversationId ? 'flex' : 'hidden xl:flex'} relative h-full min-h-0 w-full min-w-0 overflow-hidden xl:w-2/3`}
      >
        {conversationId && activeMessages.length > 0 ? (
          <ChatWindow key={conversationId} chatMessages={activeMessages} setChatMessages={setChatMessagesData} />
        ) : conversationId && isError ? (
          <div className="flex w-full items-center justify-center gap-2" role="alert">
            Could not load this conversation.
            <button type="button" className="text-sky-600 underline" onClick={() => void refetch()}>Try again</button>
          </div>
        ) : (
          <div className="flex w-full items-center justify-center" role="status">
            {conversationId && isFetching ? 'Loading conversation…' : 'Select a user to chat with.'}
          </div>
        )}
      </div>
    </div>
  );
};

export default Chat;
