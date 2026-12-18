import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import AddGig from 'src/features/gigs/components/AddGig';
import EditGig from 'src/features/gigs/components/EditGig';

const api = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
  find: vi.fn(),
  dispatch: vi.fn(),
  error: vi.fn(),
  success: vi.fn(),
  verified: true,
}));
vi.mock('src/store/store', () => ({
  useAppDispatch: () => api.dispatch,
  useAppSelector: (select: (data: unknown) => unknown) =>
    select({
      authUser: { username: 'Seller', emailVerified: api.verified, profilePicture: 'avatar.png' },
      seller: { _id: 'seller-1', totalGigs: 3 },
    }),
}));
vi.mock('src/features/gigs/services/gigs.service', () => ({
  useCreateGigMutation: () => [api.create, {}],
  useUpdateGigMutation: () => [api.update, {}],
  useGetGigByIdQuery: api.find,
}));
vi.mock('src/shared/utils/utils.service', async (original) => ({
  ...(await original<typeof import('src/shared/utils/utils.service')>()),
  showErrorToast: api.error,
  showSuccessToast: api.success,
}));
vi.mock('react-quill', async () => {
  const { forwardRef, useImperativeHandle, useRef } = await import('react');
  type Editor = { getText: () => string };
  type Props = {
    value: string;
    onChange: (text: string, delta: unknown, source: string, editor: Editor) => void;
  };
  return {
    default: forwardRef<{ editor: Editor; getEditor: () => Editor }, Props>(
      ({ value, onChange }, ref) => {
        const content = useRef(value);
        const onTextChange = useRef<() => void>();
        content.current = value;
        useImperativeHandle(ref, () => {
          const editor = {
            getText: () => content.current,
            getLength: () => content.current.length + 1,
            on: (_event: string, callback: () => void) => {
              onTextChange.current = callback;
            },
            deleteText: (start: number, length: number) => {
              content.current =
                content.current.slice(0, start) + content.current.slice(start + length);
            },
          };
          return { editor, getEditor: () => editor };
        }, []);
        return (
          <textarea
            aria-label="Gig description"
            value={value}
            onChange={(event) => {
              content.current = event.target.value;
              onTextChange.current?.();
              onChange(content.current, null, 'user', { getText: () => content.current });
            }}
          />
        );
      },
    ),
  };
});

const example = {
  _id: 'gig-1',
  id: 'gig-1',
  sellerId: 'seller-1',
  title: 'Build a React site',
  basicTitle: 'Starter',
  basicDescription: 'Single page',
  description: 'A complete single page',
  categories: 'Programming & Tech',
  price: 50,
  expectedDelivery: '2 Days Delivery',
  coverImage: 'cover.png',
  tags: ['react'],
  subCategories: ['websites'],
};
const titleField = "I will build something I'm good at.";
const settings = { v7_startTransition: true, v7_relativeSplatPath: true };
function openEditor(edit = false, fromNavigation = true) {
  const pathname = edit ? '/manage_gigs/edit/gig-1' : '/manage_gigs/new/seller-1';
  return render(
    <MemoryRouter
      future={settings}
      initialEntries={[{ pathname, state: edit && fromNavigation ? example : null }]}
    >
      <Routes>
        <Route path="/manage_gigs/new/:sellerId" element={<AddGig />} />
        <Route path="/manage_gigs/edit/:gigId" element={<EditGig />} />
        <Route path="/seller_profile/:username/:sellerId/edit" element={<h1>Seller profile</h1>} />
        <Route
          path="/gig/:username/:title/:sellerId/:gigId/view"
          element={<h1>Gig published</h1>}
        />
      </Routes>
    </MemoryRouter>,
  );
}
const change = (placeholder: string, value: string) =>
  fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } });
function tag(placeholder: string, value: string) {
  change(placeholder, value);
  fireEvent.keyDown(screen.getByPlaceholderText(placeholder), { key: ',' });
}
function choose(label: string, option: string) {
  fireEvent.click(screen.getByRole('button', { name: label }));
  fireEvent.click(screen.getByText(option, { exact: true }));
}
async function completeDraft(container: HTMLElement) {
  change(titleField, 'Build a React site');
  change("Write what exactly you'll do in short.", 'Starter');
  change('Write a brief description...', 'Single page');
  fireEvent.change(screen.getByLabelText('Gig description'), {
    target: { value: 'A complete single page' },
  });
  choose('', 'Programming & Tech');
  tag('E.g. Website development, Mobile apps', 'websites');
  tag('Enter search terms for your gig', 'react');
  change('Enter minimum price', '50');
  choose('Expected delivery', '2 Days Delivery');
  const cover = container.querySelector('input[type=file]')!;
  fireEvent.change(cover, {
    target: { files: [new File(['cover'], 'cover.png', { type: 'image/png' })] },
  });
  await waitFor(() =>
    expect(screen.getByAltText('Cover Image')).toHaveAttribute(
      'src',
      'data:image/png;base64,Y292ZXI=',
    ),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  api.verified = true;
  api.find.mockReturnValue({ data: { gig: example }, isLoading: false });
  api.create.mockReturnValue({ unwrap: async () => ({ gig: example }) });
  api.update.mockReturnValue({ unwrap: async () => ({ gig: example }) });
});

describe('gig editor', () => {
  it('validates an incomplete draft before calling the create endpoint', async () => {
    openEditor();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Create Gig' }));
    });
    expect(api.create).not.toHaveBeenCalled();
    expect(screen.getByPlaceholderText(titleField)).toHaveValue('');
  });

  it('creates a gig with the cover, price and tags from the seller form', async () => {
    const { container } = openEditor();
    await completeDraft(container);
    fireEvent.click(screen.getByRole('button', { name: 'Create Gig' }));
    expect(await screen.findByRole('heading', { name: 'Gig published' })).toBeVisible();
    expect(api.create).toHaveBeenCalledWith(
      expect.objectContaining({
        sellerId: 'seller-1',
        title: example.title,
        description: example.description,
        tags: ['react'],
        subCategories: ['websites'],
        price: 50,
        coverImage: 'data:image/png;base64,Y292ZXI=',
      }),
    );
    expect(api.dispatch).toHaveBeenCalledWith(
      expect.objectContaining({ payload: expect.objectContaining({ totalGigs: 4 }) }),
    );
  });

  it('requires confirmation before discarding an edited create form', async () => {
    openEditor();
    change(titleField, 'Unsaved draft');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('Cancel Gig Creation')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Yes, Cancel' }));
    expect(await screen.findByRole('heading', { name: 'Seller profile' })).toBeVisible();
  });

  it('displays the verification notice before an unverified seller creates a gig', () => {
    api.verified = false;
    openEditor();
    expect(screen.getByText(/verify your email/i)).toBeVisible();
  });

  it('shows an error and retains a complete draft when saving a new gig fails', async () => {
    api.create.mockReturnValue({
      unwrap: async () => {
        throw new Error('Gateway failure');
      },
    });
    const { container } = openEditor();
    await completeDraft(container);
    fireEvent.click(screen.getByRole('button', { name: 'Create Gig' }));
    await waitFor(() => expect(api.error).toHaveBeenCalledWith('Error creating gig'));
    expect(screen.getByPlaceholderText(titleField)).toHaveValue(example.title);
    expect(screen.queryByRole('heading', { name: 'Gig published' })).toBeNull();
  });

  it.each([false, true])(
    'returns to the seller profile without confirmation when the draft is unchanged (edit = %s)',
    async (edit) => {
      openEditor(edit);
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(await screen.findByRole('heading', { name: 'Seller profile' })).toBeVisible();
    },
  );

  it.each([false, true])(
    'rejects a non-image cover and leaves the current cover intact (edit = %s)',
    (edit) => {
      const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
      const { container } = openEditor(edit);
      const cover = screen.getByAltText('Cover Image');
      const current = cover.getAttribute('src');
      const upload = container.querySelector('input[type=file]')!;
      fireEvent.click(upload);
      fireEvent.change(upload, {
        target: { files: [new File(['text'], 'cover.txt', { type: 'text/plain' })] },
      });
      expect(alert).toHaveBeenCalledWith('File cover.txt not accepted');
      expect(cover).toHaveAttribute('src', current);
    },
  );

  it.each([false, true])(
    'opens the upload picker only from the displayed cover control (edit = %s)',
    (edit) => {
      const { container } = openEditor(edit);
      const upload = container.querySelector<HTMLInputElement>('input[type=file]')!;
      const picker = vi.spyOn(upload, 'click');
      const region = upload.parentElement!;
      expect(region.querySelector('svg')).toBeNull();
      fireEvent.mouseEnter(region);
      const camera = region.querySelector('svg')!;
      fireEvent.click(camera);
      expect(picker).toHaveBeenCalledOnce();
      fireEvent.mouseLeave(region);
      expect(region.querySelector('svg')).toBeNull();
    },
  );

  it.each([false, true])('enforces the description size limit (edit = %s)', (edit) => {
    openEditor(edit);
    const editor = screen.getByLabelText('Gig description');
    fireEvent.change(editor, { target: { value: 'x'.repeat(1240) } });
    expect(editor).toHaveValue('x'.repeat(1200));
    expect(screen.getByText('0/1200 Characters')).toBeVisible();
  });

  it.each([false, true])(
    'preserves the draft when dismissing the discard dialog (edit = %s)',
    (edit) => {
      openEditor(edit);
      change(titleField, 'Retained draft');
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(screen.getByRole('button', { name: 'Yes, Cancel' })).toBeVisible();
      fireEvent.click(screen.getAllByRole('button', { name: 'Cancel' })[0]);
      expect(screen.queryByRole('button', { name: 'Yes, Cancel' })).toBeNull();
      expect(screen.getByPlaceholderText(titleField)).toHaveValue('Retained draft');
    },
  );

  it('ignores duplicate and whitespace-only tags and applies explicit removal', async () => {
    openEditor(true);
    const placeholder = 'Enter search terms for your gig';
    tag(placeholder, '  react  ');
    expect(screen.getAllByText('react')).toHaveLength(1);
    tag(placeholder, '   ');
    expect(screen.getAllByText('react')).toHaveLength(1);
    fireEvent.click(screen.getByText('react'));
    expect(screen.queryByText('react')).toBeNull();
  });

  it('loads a fresh edit link and populates fields from the API result', () => {
    openEditor(true, false);
    expect(api.find).toHaveBeenCalledWith('gig-1', { skip: false });
    expect(screen.getByPlaceholderText(titleField)).toHaveValue(example.title);
    expect(screen.getByLabelText('Gig description')).toHaveValue(example.description);
    expect(screen.getByText('react')).toBeVisible();
  });

  it('saves edited values with the selected gig ID', async () => {
    const { container } = openEditor(true);
    change(titleField, 'React site v2');
    change("Write what exactly you'll do in short.", 'Updated package');
    change('Write a brief description...', 'Two pages');
    change('Enter minimum price', '60');
    fireEvent.change(screen.getByLabelText('Gig description'), {
      target: { value: 'Updated full description' },
    });
    choose('Programming & Tech', 'Business');
    choose('2 Days Delivery', '3 Days Delivery');
    tag('Enter search terms for your gig', 'vite');
    const cover = container.querySelector('input[type=file]')!;
    fireEvent.change(cover, {
      target: { files: [new File(['updated'], 'cover.png', { type: 'image/png' })] },
    });
    await waitFor(() =>
      expect(screen.getByAltText('Cover Image').getAttribute('src')).toMatch(/^data:/),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Edit Gig' }));
    expect(await screen.findByRole('heading', { name: 'Gig published' })).toBeVisible();
    expect(api.update).toHaveBeenCalledWith({
      gigId: 'gig-1',
      gig: expect.objectContaining({
        title: 'React site v2',
        price: 60,
        tags: ['react', 'vite'],
        categories: 'Business',
        expectedDelivery: '3 Days Delivery',
      }),
    });
    expect(api.success).toHaveBeenCalledWith('Updated gig successfully.');
  });

  it('shows a save error and lets the seller discard changes after a failed update', async () => {
    api.update.mockReturnValue({
      unwrap: async () => {
        throw new Error('Gateway failure');
      },
    });
    openEditor(true);
    change(titleField, 'Unsaved draft');
    fireEvent.click(screen.getByRole('button', { name: 'Edit Gig' }));
    await waitFor(() => expect(api.error).toHaveBeenCalledWith('Error updating gig'));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('Cancel Gig Edit')).toBeVisible();
  });
});
