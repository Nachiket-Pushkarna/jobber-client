import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ChatFile from 'src/features/chat/components/chatwindow/ChatFile';
import type { IMessageDocument } from 'src/features/chat/interfaces/chat.interface';
import type { IOrderDocument } from 'src/features/order/interfaces/order.interface';
import MessageDropdown from 'src/shared/header/components/MessageDropDown';
import DeliverWorkModal from 'src/shared/modals/DeliverWorkModal';
import OfferModal from 'src/shared/modals/OfferModal';
import type { RootState } from 'src/store/store';

const boundary = vi.hoisted(() => ({
  state: {} as RootState,
  list: [] as IMessageDocument[],
  getBlob: vi.fn(),
  download: vi.fn(),
  deliver: vi.fn(),
  uploading: false,
  markRead: vi.fn(),
  save: vi.fn(),
  unwrap: vi.fn(),
  error: vi.fn(),
  success: vi.fn(),
}));

vi.mock('src/store/store', () => ({
  useAppSelector: (select: (state: RootState) => unknown) => select(boundary.state),
}));
vi.mock('src/features/order/services/order.service', () => ({
  useDeliverOrderMutation: () => [boundary.deliver, { isLoading: boundary.uploading }],
}));
vi.mock('src/features/chat/services/chat.service', () => ({
  useSaveChatMessageMutation: () => [boundary.save],
  useGetConversationListQuery: () => ({ isSuccess: true, data: { conversations: boundary.list } }),
  useMarkMessagesAsReadMutation: () => [boundary.markRead],
}));
vi.mock('src/shared/utils/utils.service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('src/shared/utils/utils.service')>()),
  getFileBlob: boundary.getBlob,
  downloadFile: boundary.download,
  showErrorToast: boundary.error,
  showSuccessToast: boundary.success,
}));

beforeEach(() => {
  vi.resetAllMocks();
  boundary.state = { authUser: { username: 'Avi' }, seller: { username: 'Avi' } } as RootState;
  boundary.list = [];
  boundary.uploading = false;
  boundary.save.mockReturnValue({ unwrap: boundary.unwrap });
  boundary.unwrap.mockResolvedValue({});
  boundary.deliver.mockResolvedValue({ data: { order: {} } });
  boundary.markRead.mockResolvedValue({});
});

describe('delivery attachments', () => {
  it('reads the selected PDF and sends its data, filename and response to the order mutation', async () => {
    const close = vi.fn();
    const { container } = render(
      <DeliverWorkModal order={{ orderId: 'order-1' } as IOrderDocument} onClose={close} />,
    );
    const deliver = screen.getByRole('button', { name: 'Deliver' });
    expect(deliver).toBeDisabled();
    const input = container.querySelector('input[type=file]')!;
    const picker = vi.spyOn(input as HTMLInputElement, 'click').mockImplementation(() => {});
    fireEvent.click(screen.getByText('Upload work'));
    expect(picker).toHaveBeenCalledOnce();
    fireEvent.click(input);
    const file = new File(['Done'], 'work.pdf', { type: 'application/pdf' });
    fireEvent.change(input, { target: { files: [file] } });
    expect(screen.getByText('work.pdf')).toBeVisible();
    expect(deliver).toBeDisabled();
    fireEvent.change(screen.getByPlaceholderText('Add a response to buyer...'), {
      target: { value: 'Here is your file' },
    });
    fireEvent.click(deliver);
    await waitFor(() => expect(close).toHaveBeenCalledOnce());
    expect(boundary.deliver).toHaveBeenCalledWith({
      orderId: 'order-1',
      body: {
        message: 'Here is your file',
        file: 'data:application/pdf;base64,RG9uZQ==',
        fileSize: 4,
        fileName: 'work.pdf',
        fileType: 'pdf',
      },
    });
  });

  it('rejects unsupported files and lets the seller remove a valid file from the preview', () => {
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
    const { container } = render(<DeliverWorkModal />);
    const input = container.querySelector('input[type=file]')!;
    fireEvent.change(input, { target: { files: [new File(['x'], 'file.exe')] } });
    expect(alert).toHaveBeenCalledWith(expect.stringContaining('Only files of type'));
    expect(screen.queryByText('file.exe')).toBeNull();
    fireEvent.change(input, { target: { files: [new File(['z'], 'work.zip')] } });
    const preview = screen.getByText('work.zip').parentElement!.parentElement!;
    fireEvent.click(preview.querySelector('svg:last-child')!);
    expect(screen.getByText('Upload work')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Deliver' })).toBeDisabled();
  });

  it('shows uploading state and lets the seller cancel the dialog', () => {
    boundary.uploading = true;
    const close = vi.fn();
    render(<DeliverWorkModal onClose={close} />);
    expect(screen.getByText('Uploading...')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(close).toHaveBeenCalledOnce();
  });

  it('keeps the delivery dialog open if the local attachment cannot be read', async () => {
    vi.spyOn(FileReader.prototype, 'readAsDataURL').mockImplementation(function (this: FileReader) {
      this.dispatchEvent(new ProgressEvent('error'));
    });
    const close = vi.fn();
    const { container } = render(<DeliverWorkModal onClose={close} />);
    fireEvent.change(container.querySelector('input[type=file]')!, {
      target: { files: [new File(['work'], 'work.pdf', { type: 'application/pdf' })] },
    });
    fireEvent.change(screen.getByPlaceholderText('Add a response to buyer...'), {
      target: { value: 'My delivery' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Deliver' }));
    await waitFor(() => expect(boundary.error).toHaveBeenCalledWith('Error deliverying order.'));
    expect(boundary.deliver).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
  });
});

describe('custom offers', () => {
  it.each([
    [undefined, 'Custom offer'],
    ['  Responsive site  ', 'Responsive site'],
  ])(
    'sends a priced offer to the active conversation with the displayed title',
    async (gigTitle, title) => {
      const close = vi.fn();
      render(
        <OfferModal
          header="Send a custom offer"
          gigTitle={gigTitle}
          authUser={boundary.state.authUser}
          receiver={{ username: 'Buyer', profilePicture: 'buyer.png' }}
          singleMessage={{ conversationId: 'thread-1', gigId: 'gig-1' }}
          cancelBtnHandler={close}
        />,
      );
      expect(screen.getByText(title)).toBeVisible();
      const price = screen.getByPlaceholderText('Enter custom price');
      const submit = screen.getByRole('button', { name: 'Send Offer' });
      fireEvent.change(screen.getByPlaceholderText('Write a description...'), {
        target: { value: 'Two-page website' },
      });
      fireEvent.change(price, { target: { value: '-10' } });
      expect(submit).toBeDisabled();
      fireEvent.change(price, { target: { value: '125' } });
      fireEvent.click(screen.getByRole('button', { name: 'Expected delivery' }));
      fireEvent.click(screen.getByText('2 Days Delivery'));
      fireEvent.click(submit);
      await waitFor(() => expect(close).toHaveBeenCalledOnce());
      expect(boundary.save).toHaveBeenCalledWith(
        expect.objectContaining({
          conversationId: 'thread-1',
          gigId: 'gig-1',
          hasOffer: true,
          senderUsername: 'Avi',
          receiverUsername: 'Buyer',
          offer: expect.objectContaining({
            gigTitle: title,
            price: 125,
            deliveryInDays: 2,
            description: 'Two-page website',
            accepted: false,
            cancelled: false,
          }),
        }),
      );
    },
  );

  it('keeps the offer open when the save request rejects', async () => {
    boundary.unwrap.mockRejectedValue(new Error('Failed to send'));
    const close = vi.fn();
    render(<OfferModal cancelBtnHandler={close} />);
    fireEvent.change(screen.getByPlaceholderText('Write a description...'), {
      target: { value: 'Work' },
    });
    fireEvent.change(screen.getByPlaceholderText('Enter custom price'), {
      target: { value: '50' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Expected delivery' }));
    fireEvent.click(screen.getByText('2 Days Delivery'));
    fireEvent.click(screen.getByRole('button', { name: 'Send Offer' }));
    await waitFor(() => expect(boundary.error).toHaveBeenCalledWith('Error sending gig offer.'));
    expect(close).not.toHaveBeenCalled();
  });
});

describe('chat downloads', () => {
  it.each([
    ['png', 'img'],
    ['mp4', 'video'],
    ['zip', 'svg'],
  ])('shows a preview for %s attachments', (extension, tag) => {
    const { container } = render(
      <ChatFile
        message={{
          file: 'https://example.com/file.' + extension,
          fileSize: '2048',
          fileType: extension,
        }}
      />,
    );
    expect(screen.getByText('(2.0 KB)')).toBeVisible();
    expect(container.firstElementChild!.firstElementChild!.querySelector(tag)).not.toBeNull();
  });

  it.each([false, true])(
    'downloads a chat file and handles transfer failure (fails = %s)',
    async (fails) => {
      if (fails) boundary.getBlob.mockRejectedValue(new Error('Unavailable'));
      else boundary.getBlob.mockResolvedValue({ data: new Uint8Array([26, 66]) });
      const createObjectURL = vi.fn().mockReturnValue('blob:chat-file');
      vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL }));
      const { container } = render(
        <ChatFile
          message={{
            file: 'https://example.com/file.pdf',
            fileName: 'file.pdf',
            fileSize: '2',
            fileType: 'pdf',
          }}
        />,
      );
      fireEvent.click(container.querySelector('svg')!);
      expect(boundary.getBlob).toHaveBeenCalledWith('https://example.com/file.pdf');
      await waitFor(() => {
        if (fails) expect(boundary.error).toHaveBeenCalledWith('Error downloading file.');
        else {
          expect(createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
          expect(boundary.download).toHaveBeenCalledWith('blob:chat-file', 'file.pdf');
        }
      });
    },
  );
});

function InboxRoute() {
  return <output aria-label="Inbox path">{useLocation().pathname}</output>;
}

function openInbox() {
  const close = vi.fn();
  render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <MessageDropdown setIsMessageDropdownOpen={close} />
      <InboxRoute />
    </MemoryRouter>,
  );
  return close;
}

describe('inbox preview', () => {
  it('shows newest conversations first and marks an incoming unread message after opening it', async () => {
    boundary.list = [
      {
        _id: 'older',
        senderUsername: 'Avi',
        receiverUsername: 'Other',
        body: 'Old message',
        createdAt: new Date('2026-06-01'),
        isRead: true,
      },
      {
        _id: 'newer',
        senderUsername: 'Buyer',
        receiverUsername: 'Avi',
        body: 'Latest message',
        createdAt: new Date('2026-06-02'),
        isRead: false,
        conversationId: 'thread-1',
      },
    ];
    const close = openInbox();
    const newest = screen.getByText('Latest message');
    const oldest = screen.getByText('Me: Old message');
    expect(newest.compareDocumentPosition(oldest) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(newest);
    expect(screen.getByLabelText('Inbox path')).toHaveTextContent('/inbox/buyer/thread-1');
    await waitFor(() => expect(boundary.markRead).toHaveBeenCalledWith('newer'));
    expect(close).toHaveBeenCalledWith(false);
  });

  it('opens the full inbox from the empty preview', () => {
    const close = openInbox();
    expect(screen.getByText('No messages to show')).toBeVisible();
    fireEvent.click(screen.getByText('View all'));
    expect(screen.getByLabelText('Inbox path')).toHaveTextContent('/inbox');
    expect(close).toHaveBeenCalledWith(false);
  });

  it('keeps the selected conversation open if marking the preview read throws', async () => {
    boundary.markRead.mockRejectedValueOnce(new Error('Update interrupted'));
    boundary.list = [
      {
        _id: 'unread-1',
        senderUsername: 'Buyer',
        receiverUsername: 'Avi',
        body: 'Unread message',
        isRead: false,
        conversationId: 'thread-3',
      },
    ];
    openInbox();
    fireEvent.click(screen.getByText('Unread message'));
    await waitFor(() => expect(boundary.error).toHaveBeenCalledWith('Error occured'));
    expect(screen.getByLabelText('Inbox path')).toHaveTextContent('/inbox/buyer/thread-3');
  });

  it('opens an outgoing thread without marking its prior message as read', () => {
    boundary.list = [
      {
        _id: 'sent-1',
        senderUsername: 'Avi',
        receiverUsername: 'Buyer',
        body: 'Outgoing message',
        isRead: false,
        conversationId: 'thread-2',
      },
    ];
    const close = openInbox();
    fireEvent.click(screen.getByText('Me: Outgoing message'));
    expect(screen.getByLabelText('Inbox path')).toHaveTextContent('/inbox/buyer/thread-2');
    expect(close).toHaveBeenCalledWith(false);
    expect(boundary.markRead).not.toHaveBeenCalled();
  });
});
