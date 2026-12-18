import { BaseQueryFn, FetchArgs, fetchBaseQuery, FetchBaseQueryError } from "@reduxjs/toolkit/query";
import { createApi } from "@reduxjs/toolkit/query/react";
import { getDataFromSessionStorage } from "src/shared/utils/session-storage";

const BASE_ENDPOINT = import.meta.env.DEV ? '' : import.meta.env.VITE_BASE_ENDPOINT ?? '';

const baseQuery = fetchBaseQuery({
  baseUrl: `${BASE_ENDPOINT}/api/gateway/v1`,
  prepareHeaders: (headers) => {
    headers.set('Content-Type', 'application/json');
    headers.set('Accept', 'application/json');
    return headers;
  },
  credentials: 'include'
});

const baseQueryWithReAuth: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (args, api, extraOptions) => {
  const result = await baseQuery(args, api, extraOptions);
  if (result.error && result.error.status === 401) {
    const loggedInUsername: string | null = getDataFromSessionStorage('loggedInuser');
    if (loggedInUsername) {
      const refresh = await baseQuery({
        url: `/auth/refresh-token/${encodeURIComponent(loggedInUsername)}`,
        method: 'POST',
        timeout: 10_000
      }, api, extraOptions);
      if (!refresh.error) return baseQuery(args, api, extraOptions);
      const refreshStatus = refresh.error.status;
      if (refreshStatus === 'FETCH_ERROR' || refreshStatus === 'TIMEOUT_ERROR' ||
          (typeof refreshStatus === 'number' && refreshStatus >= 500)) {
        return refresh;
      }
    }
  }
  return result;
};

export const api = createApi({
  reducerPath: 'clientApi',
  baseQuery: baseQueryWithReAuth,
  tagTypes: ['Auth', 'Currentuser', 'Buyer', 'Seller', 'Chat', 'Checkout', 'Gigs', 'Search', 'Review', 'Order', 'Notification'],
  endpoints: () => ({})
});
