import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import Invoice from 'src/features/order/components/Invoice/Invoice';
import { OrderContext } from 'src/features/order/context/OrderContext';
import type { IOrderInvoice } from 'src/features/order/interfaces/order.interface';

vi.mock('@react-pdf/renderer', () => ({
  Document: ({ children }: { children: ReactNode }) => <article>{children}</article>,
  Page: ({ children, size }: { children: ReactNode; size: string }) => (
    <section aria-label={size}>{children}</section>
  ),
  View: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Text: ({ children }: { children: ReactNode }) => <span>{children}</span>,
  Link: ({ children, src }: { children: ReactNode; src: string }) => <a href={src}>{children}</a>,
  StyleSheet: { create: (style: unknown) => style },
  Font: { register: vi.fn() },
}));

function show(orderInvoice?: IOrderInvoice) {
  return render(
    <OrderContext.Provider value={{ orderInvoice }}>
      <Invoice />
    </OrderContext.Provider>,
  );
}

describe('invoice document contents', () => {
  it('renders buyer details, linked order, item amounts, fees and the total on an A4 page', () => {
    show({
      invoiceId: 'INV-01',
      orderId: 'JO01',
      buyerUsername: 'Buyer',
      date: '2026-06-06',
      orderService: [
        { service: 'Design work', quantity: 2, price: 20.5 },
        { service: 'Service fee', quantity: 1, price: 2.25 },
      ],
    });
    expect(screen.getByRole('region', { name: 'A4' })).toBeVisible();
    expect(screen.getByText('Invoice INV-01')).toBeVisible();
    expect(screen.getByText('Buyer')).toBeVisible();
    expect(screen.getByRole('link', { name: 'JO01' }).getAttribute('href')).toMatch(
      /\/orders\/JO01\/activities$/,
    );
    expect(screen.getByText('Date issued')).toBeVisible();
    expect(screen.getByText('Service')).toBeVisible();
    expect(screen.getByText('Qty')).toBeVisible();
    expect(screen.getByText('Design work')).toBeVisible();
    expect(screen.getByText('20.50')).toBeVisible();
    expect(screen.getByText('41.00')).toBeVisible();
    expect(screen.getByText('Service fee')).toBeVisible();
    expect(screen.getByText('Total: $43.25')).toBeVisible();
    expect(screen.getByText(/Purchased on Jobber/)).toBeVisible();
  });

  it('renders the document shell without inventing a buyer or total when no invoice is supplied', () => {
    show();
    expect(screen.getByText('Invoice')).toBeVisible();
    expect(screen.queryByText('Date issued')).toBeNull();
    expect(screen.queryByText(/Total: \$/)).toBeNull();
  });
});
