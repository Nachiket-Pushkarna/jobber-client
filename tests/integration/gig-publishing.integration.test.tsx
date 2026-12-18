import { fireEvent, screen, waitFor } from '@testing-library/react';
import { useImperativeHandle, useRef } from 'react';
import { Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { addAuthUser } from 'src/features/auth/reducers/auth.reducer';
import AddGig from 'src/features/gigs/components/AddGig';
import { addSeller } from 'src/features/seller/reducers/seller.reducer';
import { jsonResponse, mockApi, renderIntegration } from './testHarness';

vi.mock('react-quill', async () => {
  const React = await import('react');
  type Editor = { getText: () => string; getLength: () => number; on: (_event: string, _callback: () => void) => void; deleteText: (_start: number, _length: number) => void };
  type Props = { value: string; onChange: (text: string, delta: unknown, source: string, editor: { getText: () => string }) => void };
  type QuillHandle = { editor: Editor; getEditor: () => Editor };
  const MockEditor = React.forwardRef<QuillHandle, Props>(({ value, onChange }, ref) => {
    const text = useRef(value);
    text.current = value;
    useImperativeHandle(ref, () => {
      const editor: Editor = {
        getText: () => text.current,
        getLength: () => text.current.length + 1,
        on: () => undefined,
        deleteText: () => undefined
      };
      return { editor, getEditor: () => editor };
    });
    return <textarea aria-label="Gig description" value={value} onChange={(event) => {
      text.current = event.target.value;
      onChange(text.current, null, 'user', { getText: () => text.current });
    }} />;
  });
  return { default: MockEditor };
});

describe('seller gig publishing integration', () => {
  it('validates and publishes a gig, updates seller gig count, and navigates to its detail page', async () => {
    const requests = mockApi(async (request) => {
      expect(new URL(request.url).pathname).toBe('/api/gateway/v1/gig/create');
      expect(request.method).toBe('POST');
      return jsonResponse({ gig: { id: 'gig-55', sellerId: 'seller-8' } });
    });
    const { store } = renderIntegration(
      <Routes>
        <Route path="/manage_gigs/new/:sellerId" element={<AddGig />} />
        <Route path="/gig/:username/:title/:sellerId/:gigId/view" element={<h1>Published gig details</h1>} />
      </Routes>,
      { route: '/manage_gigs/new/seller-8' }
    );
    store.dispatch(addAuthUser({ authInfo: { id: 5, username: 'Avi Rawat', email: 'avi@example.test', emailVerified: 1, profilePicture: 'avi.jpg' } }));
    store.dispatch(addSeller({ _id: 'seller-8', username: 'Avi Rawat', totalGigs: 2 } as never));

    change("I will build something I'm good at.", 'Build a React site');
    change("Write what exactly you'll do in short.", 'Starter');
    change('Write a brief description...', 'Single page');
    fireEvent.change(screen.getByLabelText('Gig description'), { target: { value: 'A complete single page' } });
    const categoryButton = screen.getByText('Category').parentElement?.parentElement?.querySelector('button');
    if (!categoryButton) throw new Error('Could not find the category dropdown');
    fireEvent.click(categoryButton);
    fireEvent.click(screen.getAllByText('Programming & Tech', { exact: true }).at(-1)!);
    tag('E.g. Website development, Mobile apps', 'websites');
    tag('Enter search terms for your gig', 'react');
    change('Enter minimum price', '50');
    choose('Expected delivery', '2 Days Delivery');
    fireEvent.change(document.querySelector<HTMLInputElement>('input[type="file"]')!, {
      target: { files: [new File(['cover'], 'cover.png', { type: 'image/png' })] }
    });
    await waitFor(() => expect(screen.getByAltText('Cover Image')).toHaveAttribute('src', 'data:image/png;base64,Y292ZXI='));
    fireEvent.click(screen.getByRole('button', { name: 'Create Gig' }));

    await waitFor(() => expect(requests).toHaveLength(1));
    expect(store.getState().seller.totalGigs).toBe(3);
    expect(await requests[0].clone().json()).toMatchObject({
      sellerId: 'seller-8', title: 'Build a React site', basicTitle: 'Starter',
      basicDescription: 'Single page', description: 'A complete single page',
      categories: 'Programming & Tech', subCategories: ['websites'], tags: ['react'],
      price: 50, expectedDelivery: '2 Days Delivery', coverImage: 'data:image/png;base64,Y292ZXI='
    });
  });
});

function change(placeholder: string, value: string) {
  fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } });
}

function choose(label: string, value: string) {
  const button = screen.getAllByRole('button').find((item) => item.textContent?.includes(label));
  if (!button) throw new Error(`Could not find the ${label} dropdown`);
  fireEvent.click(button);
  const options = screen.getAllByText(value, { exact: true });
  fireEvent.click(options[options.length - 1]);
}

function tag(placeholder: string, value: string) {
  const input = screen.getByPlaceholderText(placeholder);
  change(placeholder, value);
  fireEvent.keyDown(input, { key: ',' });
}
