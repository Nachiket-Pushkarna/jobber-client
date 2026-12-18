import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { addAuthUser } from 'src/features/auth/reducers/auth.reducer';
import AddSeller from 'src/features/seller/components/AddSeller';
import { jsonResponse, mockApi, renderIntegration } from './testHarness';

describe('seller onboarding integration', () => {
  it('creates a seller profile, updates buyer/seller state, and navigates to profile editing', async () => {
    const requests = mockApi(async (request) => {
      expect(new URL(request.url).pathname).toBe('/api/gateway/v1/seller/create');
      expect(request.method).toBe('POST');
      return jsonResponse({ seller: { _id: 'seller-8', username: 'Avi Rawat', fullName: 'Avi Rawat' } });
    });
    const { store } = renderIntegration(
      <Routes>
        <Route path="/seller_onboarding" element={<AddSeller />} />
        <Route path="/seller_profile/:username/:sellerId/edit" element={<h1>Seller Profile Editor</h1>} />
      </Routes>,
      { route: '/seller_onboarding' }
    );
    store.dispatch(addAuthUser({ authInfo: {
      id: 5, username: 'Avi Rawat', email: 'avi@example.test', emailVerified: 1,
      profilePicture: 'https://example.test/avi.jpg', profilePublicId: 'avatars/avi', country: 'India'
    } }));

    const year = String(new Date().getFullYear() - 3);
    set('fullname', 'Avi Rawat');
    set('oneliner', 'Builds accessible websites');
    set('description', 'Designs and builds websites');
    set('responseTime', '3');
    set('title', 'Developer');
    set('company', 'Acme');
    choose('Start Year', year);
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.change(screen.getByPlaceholderText('Write description...'), { target: { value: 'Built the company website.' } });
    set('university', 'Design College');
    set('major', 'Design');
    choose('Country', 'India');
    choose('Title', 'B.A.');
    choose('Year', year);
    set('skill', 'React');
    set('language', 'English');
    choose('Level', 'Fluent');
    fireEvent.click(screen.getByRole('button', { name: 'Create Profile' }));

    expect(await screen.findByRole('heading', { name: 'Seller Profile Editor' })).toBeVisible();
    await waitFor(() => expect(store.getState().buyer.isSeller).toBe(true));
    expect(store.getState().seller).toMatchObject({ _id: 'seller-8', username: 'Avi Rawat' });
    expect(requests).toHaveLength(1);
    expect(await requests[0].clone().json()).toMatchObject({
      email: 'avi@example.test', fullName: 'Avi Rawat', country: 'India', skills: ['React'],
      responseTime: 3, languages: [{ language: 'English', level: 'Fluent' }]
    });
  });
});

function named(name: string) {
  return document.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${name}"]`)!;
}

function set(name: string, value: string) {
  fireEvent.change(named(name), { target: { value } });
}

function choose(label: string, option: string) {
  const button = screen.getAllByRole('button', { name: label })[0];
  const dropdown = button.parentElement!;
  fireEvent.click(button);
  fireEvent.click(within(dropdown).getByText(option, { exact: true }));
}
