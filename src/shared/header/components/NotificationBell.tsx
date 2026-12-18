import { Popover } from '@headlessui/react';
import { useMemo } from 'react';
import { FaRegBell } from 'react-icons/fa';
import { useGetNotificationsByIdQuery, useMarkUnreadNotificationMutation } from 'src/features/order/services/notification.service';
import { updateHeader } from 'src/shared/header/reducers/header.reducer';
import { showErrorToast } from 'src/shared/utils/utils.service';
import { api } from 'src/store/api';
import { useAppDispatch, useAppSelector } from 'src/store/store';
import NotificationDropdown from './NotificationDropdown';

const NotificationBell = () => {
  const username = useAppSelector((state) => state.authUser.username) ?? '';
  const logout = useAppSelector((state) => state.logout);
  const dispatch = useAppDispatch();
  const { currentData, isError, isFetching, refetch } = useGetNotificationsByIdQuery(username, {
    skip: !username || logout,
    pollingInterval: 15000,
    refetchOnMountOrArgChange: true
  });
  const [markAsRead] = useMarkUnreadNotificationMutation();
  const notifications = useMemo(
    () => currentData?.notifications.toSorted((first, second) => new Date(second.createdAt).getTime() - new Date(first.createdAt).getTime()) ?? [],
    [currentData]
  );
  const hasUnread = notifications.some((item) => !item.isRead);

  if (!username || logout) return null;

  let statusMessage = 'No notifications yet.';
  if (isError) statusMessage = 'Could not load notifications.';
  else if (isFetching) statusMessage = 'Loading notifications…';

  return (
    <Popover className="relative flex items-center text-gray-700">
      {({ open, close }) => (
        <>
          <Popover.Button
            aria-label={hasUnread ? 'Notifications (unread)' : 'Notifications'}
            className="relative inline-flex h-10 w-10 items-center justify-center rounded hover:bg-gray-50"
            onClick={() => {
              if (!open) void refetch();
            }}
          >
            <FaRegBell aria-hidden="true" />
            {hasUnread && <span aria-hidden="true" className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[#ff62ab]" />}
          </Popover.Button>
          <Popover.Panel className="absolute right-0 top-full z-50 mt-2 w-[min(24rem,calc(100vw-3rem))]">
            <NotificationDropdown
              notifications={notifications}
              username={username}
              statusMessage={statusMessage}
              onSelect={(item) => {
                close();
                dispatch(updateHeader('home'));
                if (item.orderId) dispatch(api.util.invalidateTags(['Order', 'Review']));
                if (item._id && !item.isRead) {
                  void markAsRead(item._id).unwrap().catch(() => showErrorToast('Could not mark the notification as read.'));
                }
              }}
            />
          </Popover.Panel>
        </>
      )}
    </Popover>
  );
};

export default NotificationBell;
