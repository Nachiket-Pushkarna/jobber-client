import { filter, find } from 'lodash';
import { ChangeEvent, FC, FormEvent, ReactElement, useEffect, useRef, useState } from 'react';
import { FaArrowLeft, FaPaperclip, FaPaperPlane } from 'react-icons/fa';
import { useNavigate, useParams } from 'react-router-dom';
import { useGetGigByIdQuery } from 'src/features/gigs/services/gigs.service';
import { updateNotification } from 'src/shared/header/reducers/notification.reducer';
import TextInput from 'src/shared/inputs/TextInput';

import { TimeAgo } from 'src/shared/utils/timeago.utils';
import { firstLetterUppercase, showErrorToast } from 'src/shared/utils/utils.service';
import { socketService } from 'src/sockets/socket.service';
import { RootState, useAppDispatch, useAppSelector } from 'src/store/store';

import { IChatWindowProps, IMessageDocument } from '../../interfaces/chat.interface';
import { useSaveChatMessageMutation } from '../../services/chat.service';
import ChatFile from './ChatFile';
import ChatImagePreview from './ChatImagePreview';
import ChatOffer from './ChatOffer';
import { readAsBase64, fileType, checkFile } from 'src/shared/utils/image.utils.service';
import OfferModal from 'src/shared/modals/OfferModal';
import Button from 'src/shared/button/button';
import useChatScrollToBottom from '../../hooks/useChatScrollToBottom';

const MESSAGE_STATUS = {
  EMPTY: '',
  IS_LOADING: false,
  LOADING: true
};
const TYPING_UPDATE_INTERVAL_MS = 400;

interface ITypingPayload {
  conversationId: string;
  username: string;
  receiverUsername: string;
}

const ChatWindow: FC<IChatWindowProps> = ({ chatMessages, setChatMessages }): ReactElement => {
  const seller = useAppSelector((state: RootState) => state.seller);
  const authUser = useAppSelector((state: RootState) => state.authUser);
  const fileRef = useRef<HTMLInputElement>(null);
  const scrollRef = useChatScrollToBottom(chatMessages);
  const { username, conversationId } = useParams<string>();
  const navigate = useNavigate();
  const receiverUsername = useRef<string>(MESSAGE_STATUS.EMPTY);
  const [showImagePreview, setShowImagePreview] = useState<boolean>(MESSAGE_STATUS.IS_LOADING);
  const [displayCustomOffer, setDisplayCustomOffer] = useState<boolean>(MESSAGE_STATUS.IS_LOADING);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploadingFile, setIsUploadingFile] = useState<boolean>(MESSAGE_STATUS.IS_LOADING);
  const [message, setMessage] = useState<string>(MESSAGE_STATUS.EMPTY);
  const [isOtherTyping, setIsOtherTyping] = useState<boolean>(false);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingEventRef = useRef<number | null>(null);
  const otherTypingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dispatch = useAppDispatch();
  const latestMessage = chatMessages[chatMessages.length - 1];
  const gigId = latestMessage?.gigId;
  const { currentData: data } = useGetGigByIdQuery(gigId ?? '', { skip: !gigId });
  const [saveChatMessage] = useSaveChatMessageMutation();
  const activeConversationId = conversationId ?? latestMessage?.conversationId;
  const currentUserSentLatestMessage = authUser.username?.toLowerCase() === latestMessage?.senderUsername?.toLowerCase();
  const receiver = latestMessage
    ? currentUserSentLatestMessage
      ? { username: latestMessage.receiverUsername, profilePicture: latestMessage.receiverPicture }
      : { username: latestMessage.senderUsername, profilePicture: latestMessage.senderPicture }
    : undefined;
  const otherUsername = receiver?.username ?? username;

  const handleFileChange = (event: ChangeEvent): void => {
    const target: HTMLInputElement = event.target as HTMLInputElement;
    if (target.files) {
      const file: File = target.files[0];
      if (!checkFile(file)) {
        setSelectedFile(file);
        setShowImagePreview(MESSAGE_STATUS.LOADING);
      }
    }
  };

  const stopTyping = (): void => {
    lastTypingEventRef.current = null;
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }

    if (activeConversationId && authUser.username && otherUsername) {
      socketService.setupSocketConnection().emit('stop typing', {
        conversationId: activeConversationId,
        username: authUser.username,
        receiverUsername: otherUsername
      } satisfies ITypingPayload);
    }
  };

  const setChatMessage = (event: ChangeEvent): void => {
    const value = (event.target as HTMLInputElement).value;
    setMessage(value);

    if (!value.trim() || !activeConversationId || !authUser.username || !otherUsername) {
      stopTyping();
      return;
    }

    const activeSocket = socketService.setupSocketConnection();
    if (!activeSocket.connected) {
      return;
    }
    const typingPayload: ITypingPayload = {
      conversationId: activeConversationId,
      username: authUser.username,
      receiverUsername: otherUsername
    };
    const now = Date.now();
    if (lastTypingEventRef.current === null || now - lastTypingEventRef.current >= TYPING_UPDATE_INTERVAL_MS) {
      activeSocket.emit('typing', typingPayload);
      lastTypingEventRef.current = now;
    }

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = setTimeout(() => {
      if (activeSocket.connected) {
        activeSocket.emit('stop typing', typingPayload);
      }
      lastTypingEventRef.current = null;
      typingTimeoutRef.current = null;
    }, 900);
  };

  const sendMessage = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (!message && !selectedFile) {
      return;
    }
    if (!receiver?.username || !receiver.profilePicture) {
      showErrorToast('Could not identify the other person in this conversation. Reload the chat and try again.');
      return;
    }
    try {
      setIsUploadingFile(MESSAGE_STATUS.LOADING);
      const messageBody: IMessageDocument = {
        conversationId: activeConversationId,
        hasConversationId: true,
        body: message,
        gigId,
        sellerId: latestMessage?.sellerId,
        buyerId: latestMessage?.buyerId,
        senderUsername: `${authUser?.username}`,
        senderPicture: `${authUser?.profilePicture}`,
        receiverUsername: receiver.username,
        receiverPicture: receiver.profilePicture,
        isRead: false,
        hasOffer: false
      };
      if (selectedFile) {
        const dataImage: string | ArrayBuffer | null = await readAsBase64(selectedFile);
        messageBody.file = dataImage as string;
        messageBody.body = messageBody.body ? messageBody.body : '1 file sent';
        messageBody.fileType = fileType(selectedFile);
        messageBody.fileName = selectedFile.name;
        messageBody.fileSize = `${selectedFile.size}`;
      }
      const response = await saveChatMessage(messageBody).unwrap();
      if (response.messageData) {
        setChatMessages((currentMessages) =>
          currentMessages.some((currentMessage) => currentMessage._id === response.messageData?._id)
            ? currentMessages
            : [...currentMessages, response.messageData as IMessageDocument]
        );
      }
      stopTyping();
      setSelectedFile(null);
      setShowImagePreview(MESSAGE_STATUS.IS_LOADING);
      setMessage(MESSAGE_STATUS.EMPTY);
      setIsUploadingFile(MESSAGE_STATUS.IS_LOADING);
    } catch (error) {
      setMessage(MESSAGE_STATUS.EMPTY);
      setIsUploadingFile(MESSAGE_STATUS.IS_LOADING);
      showErrorToast('Error sending message.');
    }
  };

  useEffect(() => {
    const list: IMessageDocument[] = filter(chatMessages, (item: IMessageDocument) => !item.isRead && item.receiverUsername === username);
    dispatch(updateNotification({ hasUnreadMessage: list.length > 0 }));
  }, [chatMessages, dispatch, username]);

  useEffect(() => {
    const activeSocket = socketService.setupSocketConnection();
    const handleOnline = (data: string[]): void => {
      receiverUsername.current = find(data, (name: string) => name === otherUsername) as string;
    };
    const handleTyping = (payload: ITypingPayload): void => {
      if (
        payload.conversationId === activeConversationId &&
        payload.username.toLowerCase() !== `${authUser.username}`.toLowerCase()
      ) {
        setIsOtherTyping(true);
        if (otherTypingTimeoutRef.current) {
          clearTimeout(otherTypingTimeoutRef.current);
        }
        otherTypingTimeoutRef.current = setTimeout(() => {
          setIsOtherTyping(false);
          otherTypingTimeoutRef.current = null;
        }, 1600);
      }
    };
    const handleStopTyping = (payload: ITypingPayload): void => {
      if (
        payload.conversationId === activeConversationId &&
        payload.username.toLowerCase() !== `${authUser.username}`.toLowerCase()
      ) {
        setIsOtherTyping(false);
        if (otherTypingTimeoutRef.current) {
          clearTimeout(otherTypingTimeoutRef.current);
          otherTypingTimeoutRef.current = null;
        }
      }
    };

    activeSocket.on('online', handleOnline);
    activeSocket.on('typing', handleTyping);
    activeSocket.on('stop typing', handleStopTyping);
    if (activeConversationId) {
      activeSocket.emit('join conversation', activeConversationId);
    }
    activeSocket.emit('getLoggedInUsers', '');

    return () => {
      if (activeConversationId) {
        if (authUser.username && otherUsername) {
          activeSocket.emit('stop typing', {
            conversationId: activeConversationId,
            username: authUser.username,
            receiverUsername: otherUsername
          } satisfies ITypingPayload);
        }
        activeSocket.emit('leave conversation', activeConversationId);
      }
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = null;
      }
      lastTypingEventRef.current = null;
      if (otherTypingTimeoutRef.current) {
        clearTimeout(otherTypingTimeoutRef.current);
        otherTypingTimeoutRef.current = null;
      }
      activeSocket.off('online', handleOnline);
      activeSocket.off('typing', handleTyping);
      activeSocket.off('stop typing', handleStopTyping);
    };
  }, [activeConversationId, authUser.username, otherUsername]);

  return (
    <>
      {displayCustomOffer && (
        <OfferModal
          header="Create Custom Offer"
          gigTitle={data && data?.gig?.title ? data?.gig?.title : ''}
          singleMessage={latestMessage}
          receiver={receiver}
          authUser={authUser}
          cancelBtnHandler={() => setDisplayCustomOffer(MESSAGE_STATUS.IS_LOADING)}
        />
      )}
      <div className="flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden">
          <div className="border-grey flex w-full shrink-0 items-center gap-3 border-b px-3 py-2 sm:px-5">
            <button
              type="button"
              className="rounded p-2 text-sky-500 hover:bg-sky-50 focus:outline-none focus:ring-2 focus:ring-sky-400 xl:hidden"
              aria-label="Back to conversations"
              onClick={() => navigate('/inbox')}
            >
              <FaArrowLeft />
            </button>
            <div className="min-w-0 flex-1">
              <div className="truncate text-base font-semibold sm:text-lg">{firstLetterUppercase(`${username}`)}</div>
              {isOtherTyping ? (
                <div className="flex items-center gap-2 pb-1 text-xs font-normal text-sky-500" aria-live="polite">
                  <span>is typing</span>
                  <span className="inline-flex items-center gap-1" aria-hidden="true">
                    <span className="h-1 w-1 animate-bounce rounded-full bg-sky-500 [animation-delay:-0.3s]" />
                    <span className="h-1 w-1 animate-bounce rounded-full bg-sky-500 [animation-delay:-0.15s]" />
                    <span className="h-1 w-1 animate-bounce rounded-full bg-sky-500" />
                  </span>
                </div>
              ) : receiver?.username && receiverUsername.current === receiver.username ? (
                <div className="flex gap-1 pb-1 text-xs font-normal">
                  Online
                  <span className="flex h-2.5 w-2.5 self-center rounded-full border-2 border-white bg-green-400"></span>
                </div>
              ) : null}
            </div>
          </div>
          <div className="relative min-h-0 flex-1">
            <div className="absolute inset-0 flex w-full min-w-0 flex-col overflow-y-auto" ref={scrollRef}>
              {chatMessages.map((message, index) => (
                <div key={message._id?.toString() ?? `message-${index}`} className="mb-4">
                  <div className="flex w-full cursor-pointer items-center space-x-4 px-5 py-2 hover:bg-[#f5fbff]">
                    <div className="flex self-start">
                      <img className="h-10 w-10 object-cover rounded-full" src={message.senderPicture} alt="" />
                    </div>
                    <div className="w-full text-sm dark:text-white">
                      <div className="flex gap-x-2 pb-1 font-bold text-[#777d74]">
                        <span>{message.senderUsername}</span>
                        <span className="mt-1 self-center text-xs font-normal">{TimeAgo.dayMonthYear(`${message.createdAt}`)}</span>
                      </div>
                      <div className="flex flex-col text-[#777d74]">
                        <span>{message.body}</span>
                        {message.hasOffer && <ChatOffer message={message} seller={seller} gig={data?.gig} />}
                        {message.file && <ChatFile message={message} />}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="relative z-10 flex shrink-0 flex-col">
            {showImagePreview && (
              <ChatImagePreview
                image={URL.createObjectURL(selectedFile as File)}
                file={selectedFile as File}
                isLoading={isUploadingFile}
                message={message}
                handleChange={setChatMessage}
                onSubmit={sendMessage}
                onRemoveImage={() => {
                  setSelectedFile(null);
                  setShowImagePreview(MESSAGE_STATUS.IS_LOADING);
                }}
              />
            )}
            {!showImagePreview && (
              <div className="bottom-0 left-0 right-0 z-0 h-28 px-4 ">
                <form onSubmit={sendMessage} className="mb-1 w-full">
                  <TextInput
                    type="text"
                    name="message"
                    value={message}
                    className="border-grey mb-1 w-full rounded border p-3.5 text-sm font-normal text-gray-600 focus:outline-none"
                    placeholder="Enter your message..."
                    onChange={setChatMessage}
                    onBlur={stopTyping}
                  />
                </form>
                <div className="flex cursor-pointer flex-row justify-between">
                  <div className="flex gap-4">
                    {!showImagePreview && <FaPaperclip className="mt-1 self-center" onClick={() => fileRef?.current?.click()} />}
                    {!showImagePreview && latestMessage && latestMessage.sellerId === seller?._id && (
                      <Button
                        className="rounded bg-sky-500 px-6 py-3 text-center text-sm font-bold text-white hover:bg-sky-400 focus:outline-none md:px-4 md:py-2 md:text-base"
                        disabled={false}
                        label="Add Offer"
                        onClick={() => setDisplayCustomOffer(MESSAGE_STATUS.LOADING)}
                      />
                    )}
                    <TextInput
                      name="chatFile"
                      ref={fileRef}
                      type="file"
                      style={{ display: 'none' }}
                      onClick={() => {
                        if (fileRef.current) {
                          fileRef.current.value = '';
                        }
                      }}
                      onChange={handleFileChange}
                    />
                  </div>
                  <div className="flex gap-4">
                    <Button
                      className="rounded bg-sky-500 px-6 py-3 text-center text-sm font-bold text-white hover:bg-sky-400 focus:outline-none md:px-4 md:py-2 md:text-base"
                      disabled={false}
                      label={<FaPaperPlane className="self-center" />}
                      onClick={sendMessage}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
      </div>
    </>
  );
};

export default ChatWindow;
