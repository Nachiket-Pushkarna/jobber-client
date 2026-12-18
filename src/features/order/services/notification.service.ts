import type { IOrderNotifcation } from '@nachiket-pushkarna/jobber-shared';
import type { IResponse } from 'src/shared/shared.interface';
import { api } from 'src/store/api';

export type OrderBellNotification = IOrderNotifcation & { conversationId?: string };

export const notificationsApi = api.injectEndpoints({
  endpoints: (build) => ({
    getNotificationsById: build.query<{ notifications: OrderBellNotification[] }, string>({
      query: (userTo: string) => `order/notification/${encodeURIComponent(userTo)}`,
      providesTags: ['Notification']
    }),
    markUnreadNotification: build.mutation<IResponse, string>({
      query(notificationId: string) {
        return {
          url: 'order/notification/mark-as-read',
          method: 'PUT',
          body: { notificationId }
        };
      },
      invalidatesTags: ['Notification']
    })
  })
});

export const { useGetNotificationsByIdQuery, useMarkUnreadNotificationMutation } = notificationsApi;
