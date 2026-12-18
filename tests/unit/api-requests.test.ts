import { configureStore, type ThunkAction, type UnknownAction } from '@reduxjs/toolkit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { authApi } from 'src/features/auth/services/auth.service';
import { buyerApi } from 'src/features/buyer/services/buyer.service';
import { chatApi } from 'src/features/chat/services/chat.service';
import { gigsApi } from 'src/features/gigs/services/gigs.service';
import { searchGigsApi } from 'src/features/gigs/services/search.service';
import { notificationsApi } from 'src/features/order/services/notification.service';
import { ordersApi } from 'src/features/order/services/order.service';
import { reviewApi } from 'src/features/order/services/review.service';
import { sellerApi } from 'src/features/seller/services/seller.service';
import { settingsApi } from 'src/features/settings/services/settings.service';
import { saveToSessionStorage } from 'src/shared/utils/session-storage';
import { api } from 'src/store/api';

const endpoints = {
  ...authApi.endpoints,
  ...buyerApi.endpoints,
  ...chatApi.endpoints,
  ...gigsApi.endpoints,
  ...searchGigsApi.endpoints,
  ...notificationsApi.endpoints,
  ...ordersApi.endpoints,
  ...reviewApi.endpoints,
  ...sellerApi.endpoints,
  ...settingsApi.endpoints
};

const createStore = () => configureStore({
  reducer: { [api.reducerPath]: api.reducer },
  middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(api.middleware)
});

type ApiResult = { data?: unknown; error?: unknown };
type Call = ThunkAction<Promise<ApiResult>, ReturnType<ReturnType<typeof createStore>['getState']>, undefined, UnknownAction>;
type EndpointCase = [keyof typeof endpoints, unknown, string, string, unknown?];

const credentials = { username: 'Buyer', password: 'example-only' };
const registration = { ...credentials, email: 'buyer@example.test', country: 'India', profilePicture: 'avatar.png' };
const search = { query: 'query=web', from: '0', size: '10', type: 'forward' };
const message = { body: 'Hello', conversationId: 'conversation-1', senderUsername: 'Buyer', receiverUsername: 'Seller' };
const order = { orderId: 'order-1', status: 'in progress' };
const extension = { newDate: '2026-12-04' };
const work = { file: 'data:text/plain;base64,dGVzdA==', fileName: 'result.txt' };
const seller = { username: 'Seller' };
const gig = { title: 'React Website' };
const review = { rating: 5, orderId: 'order-1', review: 'Great work' };
const passwordChange = { currentPassword: 'example-old', newPassword: 'example-new' };
const recipients = { senderUsername: 'Buyer', receiverUsername: 'Avi Rawat' };
const cases: EndpointCase[] = [
  ['signUp', registration, 'POST', 'auth/signup', registration],
  ['signIn', credentials, 'POST', 'auth/signin', credentials],
  ['logout', undefined, 'POST', 'auth/signout', {}],
  ['resendEmail', { userId: 1, email: registration.email }, 'POST', 'auth/resend-email', { userId: 1, email: registration.email }],
  ['verifyEmail', 'test-token', 'PUT', 'auth/verify-email', { token: 'test-token' }],
  ['forgotPassword', registration.email, 'PUT', 'auth/forgot-password', { email: registration.email }],
  ['resetPassword', { token: 'token/part', password: 'example-new', confirmPassword: 'example-new' }, 'PUT', 'auth/reset-password/token%2Fpart', { password: 'example-new', confirmPassword: 'example-new' }],
  ['checkCurrentUser', undefined, 'GET', 'auth/currentuser'],
  ['getLoggedInUser', undefined, 'GET', 'auth/logged-in-user'],
  ['removeLoggedInUser', 'Avi Rawat', 'DELETE', 'auth/logged-in-user/Avi%20Rawat'],
  ['getAuthGigsByCategory', search, 'GET', 'auth/search/gig/0/10/forward?query=web'],
  ['getAuthGigById', 'gig-1', 'GET', 'auth/search/gig/gig-1'],
  ['getCurrentBuyerByUsername', undefined, 'GET', 'buyer/username'],
  ['getBuyerByUsername', 'Buyer', 'GET', 'buyer/Buyer'],
  ['getBuyerByEmail', undefined, 'GET', 'buyer/email'],
  ['getConversation', recipients, 'GET', 'message/conversation/Buyer/Avi%20Rawat'],
  ['getMessages', recipients, 'GET', 'message/Buyer/Avi%20Rawat'],
  ['getConversationList', 'Avi Rawat', 'GET', 'message/conversations/Avi%20Rawat'],
  ['getUserMessages', 'conversation-1', 'GET', 'message/conversation-1'],
  ['saveChatMessage', message, 'POST', 'message', message],
  ['updateOffer', { messageId: 'message-1', type: 'accepted' }, 'PUT', 'message/offer', { messageId: 'message-1', type: 'accepted' }],
  ['markMessagesAsRead', 'message-1', 'PUT', 'message/mark-as-read', { messageId: 'message-1' }],
  ['markMultipleMessagesAsRead', { ...recipients, messageId: 'message-1' }, 'PUT', 'message/mark-multiple-as-read', { ...recipients, messageId: 'message-1' }],
  ['getGigById', 'gig-1', 'GET', 'gig/gig-1'],
  ['getGigsBySellerId', 'seller-1', 'GET', 'gig/seller/seller-1'],
  ['getSellerPausedGigs', 'seller-1', 'GET', 'gig/seller/pause/seller-1'],
  ['getGigsByCategory', 'Seller', 'GET', 'gig/category/Seller'],
  ['getMoreGigsLikeThis', 'gig-1', 'GET', 'gig/similar/gig-1'],
  ['getTopRatedGigsByCategory', 'Seller', 'GET', 'gig/top/Seller'],
  ['createGig', gig, 'POST', 'gig/create', gig],
  ['updateGig', { gigId: 'gig-1', gig }, 'PUT', 'gig/gig-1', gig],
  ['updateActiveGig', { gigId: 'gig-1', active: false }, 'PUT', 'gig/active/gig-1', { active: false }],
  ['deleteGig', { gigId: 'gig-1', sellerId: 'seller-1' }, 'DELETE', 'gig/gig-1/seller-1'],
  ['searchGigs', search, 'GET', 'gig/search/0/10/forward?query=web'],
  ['getNotificationsById', 'Buyer & Seller', 'GET', 'order/notification/Buyer%20%26%20Seller'],
  ['markUnreadNotification', 'notification-1', 'PUT', 'order/notification/mark-as-read', { notificationId: 'notification-1' }],
  ['getOrderByOrderId', 'order-1', 'GET', 'order/order-1'],
  ['getOrdersBySellerId', 'seller-1', 'GET', 'order/seller/seller-1'],
  ['getOrdersByBuyerId', 'buyer-1', 'GET', 'order/buyer/buyer-1'],
  ['createOrderIntent', { gigId: 'gig-1', price: 50 }, 'POST', 'order/create-payment-intent', { gigId: 'gig-1', price: 50 }],
  ['createOrder', order, 'POST', 'order', order],
  ['cancelOrder', { paymentIntentId: 'test-intent', orderId: 'order-1', body: order }, 'PUT', 'order/cancel/order-1', { paymentIntentId: 'test-intent', orderData: order }],
  ['requestDeliveryDateExtension', { orderId: 'order-1', body: extension }, 'PUT', 'order/extension/order-1', extension],
  ['updateDeliveryDate', { orderId: 'order-1', type: 'reject', body: extension }, 'PUT', 'order/gig/reject/order-1', extension],
  ['deliverOrder', { orderId: 'order-1', body: work }, 'PUT', 'order/deliver-order/order-1', work],
  ['approveOrder', { orderId: 'order-1', body: order }, 'PUT', 'order/approve-order/order-1', order],
  ['getReviewsByGigId', 'gig-1', 'GET', 'review/gig/gig-1'],
  ['getReviewsBySellerId', 'seller-1', 'GET', 'review/seller/seller-1'],
  ['getReviewsByOrderId', 'order/1', 'GET', 'review/order/order%2F1'],
  ['addReview', { body: review }, 'POST', 'review', review],
  ['getSellerByUsername', 'Seller', 'GET', 'seller/username/Seller'],
  ['getSellerById', 'seller-1', 'GET', 'seller/id/seller-1'],
  ['getRandomSellers', '4', 'GET', 'seller/random/4'],
  ['createSeller', seller, 'POST', 'seller/create', seller],
  ['updateSeller', { sellerId: 'seller-1', seller }, 'PUT', 'seller/seller-1', seller],
  ['changePassword', passwordChange, 'PUT', 'auth/change-password', passwordChange]
];

describe('frontend API request contracts', () => {
  let store: ReturnType<typeof createStore>;
  const transport = vi.fn<(request: Request) => Promise<Response>>();
  const mockedResult = (status: number, data: object) => Promise.resolve(Response.json(data, { status }));

  beforeEach(() => {
    const NativeRequest = Request;
    // Node's Request constructor requires an absolute URL. Browsers resolve the Vite proxy URL.
    vi.stubGlobal('Request', class BrowserRequest extends NativeRequest {
      constructor(input: RequestInfo | URL, init?: RequestInit) {
        super(typeof input === 'string' ? new URL(input, 'http://jobber.test') : input, init);
      }
    });
    transport.mockReset().mockImplementation(() => mockedResult(200, { message: 'OK' }));
    vi.stubGlobal('fetch', transport);
    store = createStore();
  });

  afterEach(() => store.dispatch(api.util.resetApiState()));

  const call = (name: keyof typeof endpoints, argument?: unknown) => {
    const endpoint = endpoints[name] as { initiate: (value: unknown) => Call };
    return store.dispatch(endpoint.initiate(argument));
  };

  it('defines a request test for every registered endpoint', () => {
    expect(cases.map(([name]) => name).sort()).toEqual(Object.keys(endpoints).sort());
  });

  it.each(cases)('%s sends the expected method, URL and body', async (name, argument, method, route, body) => {
    await expect(call(name, argument)).resolves.toMatchObject({ data: { message: 'OK' } });
    expect(transport).toHaveBeenCalledOnce();
    const [request] = transport.mock.calls[0];
    const url = new URL(request.url);
    expect(request.method).toBe(method);
    expect(url.pathname + url.search).toBe('/api/gateway/v1/' + route);
    expect(request.credentials).toBe('include');
    expect(request.headers.get('Accept')).toBe('application/json');
    if (body === undefined) expect(request.body).toBeNull();
    else expect(await request.json()).toEqual(body);
  });

  it('refreshes the signed-in session after a 401 and retries the original request', async () => {
    saveToSessionStorage('true', JSON.stringify('Buyer & Seller'));
    transport
      .mockImplementationOnce(() => mockedResult(401, { message: 'Expired' }))
      .mockImplementationOnce(() => mockedResult(200, { message: 'Refreshed' }));
    await expect(call('getConversationList', 'Buyer')).resolves.toMatchObject({ data: { message: 'OK' } });
    expect(transport.mock.calls.map(([request]) => [request.method, new URL(request.url).pathname])).toEqual([
      ['GET', '/api/gateway/v1/message/conversations/Buyer'],
      ['POST', '/api/gateway/v1/auth/refresh-token/Buyer%20%26%20Seller'],
      ['GET', '/api/gateway/v1/message/conversations/Buyer']
    ]);
  });

  it('returns the original error if the session refresh fails', async () => {
    saveToSessionStorage('true', JSON.stringify('Buyer'));
    transport.mockImplementationOnce(() => mockedResult(401, { message: 'Expired' }))
      .mockImplementationOnce(() => mockedResult(403, { message: 'Forbidden' }));
    await expect(call('getConversationList', 'Buyer')).resolves.toMatchObject({ error: { status: 401, data: { message: 'Expired' } } });
    expect(transport).toHaveBeenCalledTimes(2);
  });

  it('does not refresh or retry for an anonymous user', async () => {
    transport.mockImplementationOnce(() => mockedResult(401, { message: 'Sign in required' }));
    await expect(call('checkCurrentUser')).resolves.toMatchObject({ error: { status: 401 } });
    expect(transport).toHaveBeenCalledOnce();
  });
});
