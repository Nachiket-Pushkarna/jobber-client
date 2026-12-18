import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';

import PageLoader from 'src/shared/page-loader/PageLoader';

const boundary = vi.hoisted(() => ({
  mount: vi.fn(),
  createRoot: vi.fn(),
  persist: vi.fn(),
  store: { name: 'test-store' },
  persistor: { name: 'test-persistor' },
}));

vi.mock('react-dom/client', async (original) => {
  const module = await original<typeof import('react-dom/client')>();
  return { ...module, default: { ...module, createRoot: boundary.createRoot } };
});
vi.mock('redux-persist', () => ({ persistStore: boundary.persist }));
vi.mock('src/store/store', () => ({ store: boundary.store }));
vi.mock('react-redux', () => ({
  Provider: ({ store, children }: { store: unknown; children: ReactNode }) => (
    <section aria-label={store === boundary.store ? 'App store' : 'Unexpected store'}>
      {children}
    </section>
  ),
}));
vi.mock('redux-persist/integration/react', () => ({
  PersistGate: ({ persistor, children }: { persistor: unknown; children: ReactNode }) => (
    <section
      aria-label={persistor === boundary.persistor ? 'Persisted app' : 'Unexpected persistor'}
    >
      {children}
    </section>
  ),
}));
vi.mock('react-toastify', () => ({
  ToastContainer: ({ position, autoClose }: { position: string; autoClose: number }) => (
    <aside>
      {position} {autoClose}
    </aside>
  ),
}));
vi.mock('src/App', () => ({ default: () => <main>Jobber app</main> }));

it('mounts the app and toast host inside the persisted store providers', async () => {
  const root = document.createElement('div');
  root.id = 'root';
  document.body.append(root);
  boundary.createRoot.mockReturnValue({ render: boundary.mount });
  boundary.persist.mockReturnValue(boundary.persistor);
  try {
    await import('src/main');
    expect(boundary.createRoot).toHaveBeenCalledWith(root);
    expect(boundary.persist).toHaveBeenCalledWith(boundary.store);
    expect(boundary.mount).toHaveBeenCalledOnce();
    render(boundary.mount.mock.calls[0][0]);
    const storageGate = screen.getByRole('region', { name: 'Persisted app' });
    expect(screen.getByRole('region', { name: 'App store' })).toContainElement(storageGate);
    expect(storageGate).toContainElement(screen.getByRole('main'));
    expect(storageGate).toContainElement(screen.getByText('bottom-right 3000'));
  } finally {
    root.remove();
  }
});

it('provides a viewport-sized placeholder while a page is loading', () => {
  const { container } = render(<PageLoader />);
  expect(container.firstElementChild).toHaveClass('w-screen', 'h-screen');
});
