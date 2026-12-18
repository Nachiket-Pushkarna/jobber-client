import { Link } from 'react-router-dom';
import { FaRegEnvelope, FaRegEnvelopeOpen } from 'react-icons/fa';
import type { OrderBellNotification } from 'src/features/order/services/notification.service';
import { TimeAgo } from 'src/shared/utils/timeago.utils';

interface NotificationDropdownProps {
  notifications: OrderBellNotification[];
  username: string;
  statusMessage: string;
  onSelect: (notification: OrderBellNotification) => void;
}

const NotificationDropdown = ({ notifications, username, statusMessage, onSelect }: NotificationDropdownProps) => (
  <div className="rounded border border-gray-200 bg-white shadow-md">
    <h2 className="border-b border-gray-200 px-4 py-2 text-center font-medium text-gray-700">Notifications</h2>
    <div className="max-h-[min(24rem,60vh)] overflow-y-auto">
      {notifications.map((item) => {
        const isSender = item.senderUsername.toLowerCase() === username.toLowerCase();
        const name = isSender ? item.receiverUsername : item.senderUsername;
        const picture = isSender ? item.receiverPicture : item.senderPicture;
        const destination = item.orderId
          ? `/orders/${encodeURIComponent(item.orderId)}/activities`
          : item.conversationId && `/inbox/${encodeURIComponent(name.toLowerCase())}/${encodeURIComponent(item.conversationId)}`;
        if (!destination) return null;

        return (
          <Link
            key={item._id}
            to={destination}
            onClick={() => onSelect(item)}
            className={`flex items-start gap-3 border-b border-gray-200 px-4 py-3 text-sm last:border-b-0 hover:bg-gray-50 ${item.isRead ? '' : 'bg-sky-50'}`}
          >
            {picture && <img className="h-10 w-10 shrink-0 rounded-full object-cover" src={picture} alt="" />}
            <div className="min-w-0 flex-1 break-words">
              <p><strong>{name}</strong> {item.message}</p>
              <p className="mt-1 text-xs text-gray-500">{TimeAgo.transform(item.createdAt)}</p>
            </div>
            {item.isRead ? (
              <FaRegEnvelopeOpen aria-label="Read" className="mt-1 shrink-0 text-gray-400" />
            ) : (
              <FaRegEnvelope aria-label="Unread" className="mt-1 shrink-0 text-sky-600" />
            )}
          </Link>
        );
      })}
      {notifications.length === 0 && <p role="status" className="px-4 py-8 text-center text-sm text-gray-600">{statusMessage}</p>}
    </div>
  </div>
);

export default NotificationDropdown;
