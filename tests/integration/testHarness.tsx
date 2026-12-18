import { ReactElement, ReactNode } from 'react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { render } from '@testing-library/react';
import { combineReducer } from 'src/store/store';
import { api } from 'src/store/api';

export type ApiHandler = (request: Request) => Response | Promise<Response>;

export const createIntegrationStore = () =>
  configureStore({
    reducer: combineReducer,
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(api.middleware)
  });

export const mockApi = (handler: ApiHandler): Request[] => {
  const requests: Request[] = [];
  const NativeRequest = globalThis.Request;

  // fetchBaseQuery uses browser-relative URLs; make them absolute in the jsdom/Node test runtime.
  globalThis.Request = class IntegrationRequest extends NativeRequest {
    constructor(input: RequestInfo | URL, init?: RequestInit) {
      super(typeof input === 'string' ? new URL(input, 'http://jobber.test') : input, init);
    }
  };

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init);
    requests.push(request.clone());
    return handler(request);
  }) as typeof fetch;

  return requests;
};

export const renderIntegration = (
  ui: ReactElement,
  options: { store?: ReturnType<typeof createIntegrationStore>; route?: string } = {}
) => {
  const store = options.store ?? createIntegrationStore();
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <Provider store={store}>
      <MemoryRouter initialEntries={[options.route ?? '/']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        {children}
      </MemoryRouter>
    </Provider>
  );

  return { ...render(ui, { wrapper: Wrapper }), store };
};

export const jsonResponse = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

