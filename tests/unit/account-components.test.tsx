import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ProtectedRoute from 'src/features/ProtectedRoute';
import ConfirmEmail from 'src/features/auth/components/ConfirmEmail';
import ForgotPassword from 'src/features/auth/components/ForgotPassword';
import Login from 'src/features/auth/components/Login';
import Register from 'src/features/auth/components/Register';
import ResetPassword from 'src/features/auth/components/ResetPassword';
import { addAuthUser } from 'src/features/auth/reducers/auth.reducer';
import ChangePassword from 'src/features/settings/components/ChangePassword';
import { initialAuthUserValues } from 'src/shared/utils/static-data';

const boundary = vi.hoisted(() => ({
  dispatch: vi.fn(),
  signIn: vi.fn(),
  signUp: vi.fn(),
  verifyEmail: vi.fn(),
  forgotPassword: vi.fn(),
  resetPassword: vi.fn(),
  changePassword: vi.fn(),
  currentUser: vi.fn(),
  currentBuyer: vi.fn(),
  logout: vi.fn(),
  showErrorToast: vi.fn()
}));

vi.mock('src/store/store', () => ({
  useAppDispatch: () => boundary.dispatch,
  useAppSelector: (selector: (state: unknown) => unknown) => selector({
    authUser: { id: 1, username: 'Buyer' }, header: 'home', showCategoryContainer: true
  })
}));
vi.mock('src/features/auth/services/auth.service', async (original) => ({
  ...await original<typeof import('src/features/auth/services/auth.service')>(),
  useSignInMutation: () => [boundary.signIn, { isLoading: false }],
  useSignUpMutation: () => [boundary.signUp, { isLoading: false }],
  useVerifyEmailMutation: () => [boundary.verifyEmail, { isLoading: false }],
  useForgotPasswordMutation: () => [boundary.forgotPassword, { isLoading: false }],
  useResetPasswordMutation: () => [boundary.resetPassword, { isLoading: false }],
  useCheckCurrentUserQuery: () => boundary.currentUser()
}));
vi.mock('src/features/buyer/services/buyer.service', () => ({
  useGetCurrentBuyerByUsernameQuery: () => boundary.currentBuyer()
}));
vi.mock('src/features/settings/services/settings.service', () => ({
  useChangePasswordMutation: () => [boundary.changePassword]
}));
vi.mock('src/shared/header/components/HomeHeader', () => ({
  default: () => <header>Buyer navigation</header>
}));
vi.mock('src/shared/utils/utils.service', async (original) => ({
  ...await original<typeof import('src/shared/utils/utils.service')>(),
  applicationLogout: boundary.logout,
  showErrorToast: boundary.showErrorToast
}));

const user = { ...initialAuthUserValues, id: 1, username: 'Buyer' };
const renderInRouter = (component: React.ReactElement, path = '/') => render(
  <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>{component}</MemoryRouter>
);

beforeEach(() => {
  vi.clearAllMocks();
  boundary.currentBuyer.mockReturnValue({});
  boundary.currentUser.mockReturnValue({});
});

describe('account components', () => {
  it('collects account details, country and a profile photo before sending signup', async () => {
    boundary.signUp.mockReturnValue({ unwrap: async () => ({ user }) });
    const { container } = render(<Register />);
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'Buyer' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'buyer@example.test' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'example-only' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    const signUp = screen.getByRole('button', { name: 'SIGNUP' });
    expect(signUp).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Select Country' }));
    fireEvent.change(screen.getByPlaceholderText('Search...'), { target: { value: 'India' } });
    fireEvent.click(screen.getByText('India', { exact: true }));
    expect(signUp).toBeDisabled();

    const upload = container.querySelector('input[type=file]');
    expect(upload).not.toBeNull();
    fireEvent.change(upload!, { target: { files: [new File(['avatar'], 'avatar.png', { type: 'image/png' })] } });
    await waitFor(() => expect(signUp).toBeEnabled());
    fireEvent.click(signUp);
    await waitFor(() => expect(boundary.signUp).toHaveBeenCalledWith({
      username: 'Buyer', email: 'buyer@example.test', password: 'example-only',
      country: 'India', profilePicture: 'data:image/png;base64,YXZhdGFy'
    }));
    expect(window.sessionStorage.getItem('isLoggedIn')).toBe('true');
  });

  it('blocks empty login and submits valid credentials when Enter is pressed', async () => {
    boundary.signIn.mockReturnValue({ unwrap: async () => ({ user }) });
    const browser = userEvent.setup();
    render(<Login />);
    expect(screen.getByRole('button', { name: 'LOGIN' })).toBeDisabled();

    await browser.type(screen.getByLabelText('Email or username'), 'Buyer');
    await browser.type(screen.getByLabelText('Password'), 'example-only{Enter}');
    await waitFor(() => expect(boundary.signIn).toHaveBeenCalledWith({ username: 'Buyer', password: 'example-only' }));
    expect(boundary.dispatch).toHaveBeenCalledWith(addAuthUser({ authInfo: user }));
    expect(window.sessionStorage.getItem('isLoggedIn')).toBe('true');
  });

  it('displays an invalid login response and keeps the user signed out', async () => {
    boundary.signIn.mockReturnValue({ unwrap: async () => { throw { status: 401, data: { message: 'Invalid credentials' } }; } });
    const browser = userEvent.setup();
    render(<Login />);
    await browser.type(screen.getByLabelText('Email or username'), 'Buyer');
    await browser.type(screen.getByLabelText('Password'), 'example-only');
    await browser.click(screen.getByRole('button', { name: 'LOGIN' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid credentials');
    expect(boundary.dispatch).not.toHaveBeenCalled();
    expect(window.sessionStorage.getItem('isLoggedIn')).toBeNull();
  });

  it('supports viewing the password and canceling or switching the login form', () => {
    const close = vi.fn();
    const reset = vi.fn();
    const signup = vi.fn();
    render(<Login onClose={close} onToggle={signup} onTogglePassword={reset} />);
    const password = screen.getByLabelText('Password');
    const toggle = () => password.parentElement!.querySelector('svg')!;
    expect(password).toHaveAttribute('type', 'password');
    fireEvent.click(toggle());
    expect(password).toHaveAttribute('type', 'text');
    fireEvent.click(toggle());
    expect(password).toHaveAttribute('type', 'password');
    fireEvent.submit(password.closest('form')!);
    expect(boundary.signIn).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Forgot Password?'));
    expect(reset).toHaveBeenCalledWith(true);
    fireEvent.click(screen.getByText('Join Now', { exact: false }));
    expect(signup).toHaveBeenCalledWith(true);
    fireEvent.click(screen.getByTestId('closeModal'));
    expect(close).toHaveBeenCalledOnce();
  });

  it('rejects an unsupported signup picture and displays a failed signup response', async () => {
    boundary.signUp.mockReturnValue({ unwrap: async () => { throw { status: 409, data: { message: 'Username already exists' } }; } });
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
    const { container } = render(<Register />);
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'Buyer' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'buyer@example.test' } });
    const password = screen.getByLabelText('Password');
    fireEvent.change(password, { target: { value: 'example-only' } });
    fireEvent.click(password.parentElement!.querySelector('svg')!);
    expect(password).toHaveAttribute('type', 'text');
    fireEvent.click(password.parentElement!.querySelector('svg')!);
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    const header = screen.getByRole('heading', { name: 'Join Jobber' });
    fireEvent.click(within(header.parentElement!).getAllByRole('button')[0]);
    expect(screen.getByLabelText('Email')).toHaveValue('buyer@example.test');
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select Country' }));
    fireEvent.click(screen.getByText('India', { exact: true }));
    const upload = container.querySelector<HTMLInputElement>('input[type=file]')!;
    fireEvent.click(upload);
    fireEvent.change(upload, { target: { files: [new File(['invalid'], 'invalid.txt', { type: 'text/plain' })] } });
    expect(alert).toHaveBeenCalled();
    const submit = screen.getByRole('button', { name: 'SIGNUP' });
    expect(submit).toBeDisabled();
    fireEvent.change(upload, { target: { files: [new File(['avatar'], 'avatar.png', { type: 'image/png' })] } });
    await waitFor(() => expect(submit).toBeEnabled());
    fireEvent.click(submit);
    expect(await screen.findByRole('alert')).toHaveTextContent('Username already exists');
    expect(window.sessionStorage.getItem('isLoggedIn')).toBeNull();
  });

  it('keeps signup usable after canceling the photo picker and lets the user return to sign-in', () => {
    const toggle = vi.fn();
    const { container } = render(<Register onToggle={toggle} />);
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'Buyer' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'buyer@example.test' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'example-only' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    const upload = container.querySelector<HTMLInputElement>('input[type=file]')!;
    const picker = vi.spyOn(upload, 'click');
    const avatar = screen.getByRole('img', { name: 'Profile Picture' });
    const frame = avatar.parentElement!;
    fireEvent.mouseEnter(frame);
    fireEvent.click(frame.querySelector('svg')!);
    expect(picker).toHaveBeenCalledOnce();
    fireEvent.change(upload, { target: { files: [] } });
    expect(frame.querySelector('svg')).toBeNull();
    fireEvent.mouseEnter(frame);
    fireEvent.mouseLeave(frame);
    expect(frame.querySelector('svg')).toBeNull();
    expect(screen.getByRole('button', { name: 'SIGNUP' })).toBeDisabled();
    fireEvent.click(screen.getByText('Sign In', { exact: true }));
    expect(toggle).toHaveBeenCalledWith(true);
  });

  it('renders protected content only after the server confirms the session', async () => {
    renderInRouter(<ProtectedRoute><h1>Private order</h1></ProtectedRoute>);
    expect(screen.queryByRole('heading', { name: 'Private order' })).not.toBeInTheDocument();
    boundary.currentUser.mockReturnValue({ data: { user } });
    renderInRouter(<ProtectedRoute showHomeHeader={false}><h1>Private order</h1></ProtectedRoute>);
    expect(await screen.findByRole('heading', { name: 'Private order' })).toBeVisible();
    expect(screen.queryByText('Buyer navigation')).not.toBeInTheDocument();
  });

  it('invokes logout if current-user validation fails', () => {
    boundary.currentUser.mockReturnValue({ isError: true, error: { status: 401 } });
    renderInRouter(<ProtectedRoute><h1>Private order</h1></ProtectedRoute>);
    expect(boundary.logout).toHaveBeenCalledOnce();
    expect(screen.queryByRole('heading', { name: 'Private order' })).not.toBeInTheDocument();
  });

  it('offers a retry when session validation times out without logging out', () => {
    const refetch = vi.fn();
    boundary.currentUser.mockReturnValue({ isError: true, error: { status: 'TIMEOUT_ERROR' }, refetch });
    renderInRouter(<ProtectedRoute><h1>Private order</h1></ProtectedRoute>);

    expect(screen.getByRole('alert')).toHaveTextContent('Could not verify your session.');
    expect(screen.queryByRole('heading', { name: 'Private order' })).not.toBeInTheDocument();
    expect(boundary.logout).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalledOnce();
  });

  it('submits a password change and displays the gateway error', async () => {
    boundary.changePassword.mockReturnValue({ unwrap: async () => { throw { data: { message: 'Current password is incorrect.' } }; } });
    renderInRouter(<ChangePassword />);
    fireEvent.change(screen.getByLabelText('Current Password'), { target: { value: 'example-old' } });
    fireEvent.change(screen.getByLabelText('New Password'), { target: { value: 'example-new' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Current password is incorrect.');
    expect(boundary.changePassword).toHaveBeenCalledWith({ currentPassword: 'example-old', newPassword: 'example-new' });
    expect(boundary.logout).not.toHaveBeenCalled();
  });

  it('lets the user reveal and hide their new password before saving', () => {
    renderInRouter(<ChangePassword />);
    const password = screen.getByLabelText('New Password');
    const toggle = () => password.parentElement!.querySelector('svg')!;
    expect(password).toHaveAttribute('type', 'password');
    fireEvent.click(toggle());
    expect(password).toHaveAttribute('type', 'text');
    fireEvent.click(toggle());
    expect(password).toHaveAttribute('type', 'password');
    expect(boundary.changePassword).not.toHaveBeenCalled();
  });

  it('logs out after a successful password change', async () => {
    vi.useFakeTimers();
    boundary.changePassword.mockReturnValue({ unwrap: async () => ({}) });
    renderInRouter(<ChangePassword />);
    fireEvent.change(screen.getByLabelText('Current Password'), { target: { value: 'example-old' } });
    fireEvent.change(screen.getByLabelText('New Password'), { target: { value: 'example-new' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Save Changes' })));
    expect(screen.getByRole('alert')).toHaveTextContent('Password updated successfully.');
    expect(boundary.logout).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(3000));
    expect(boundary.logout).toHaveBeenCalledOnce();
  });
});

describe('email verification and password recovery', () => {
  it('displays a failed verification response without updating the account', async () => {
    boundary.verifyEmail.mockReturnValue({ unwrap: async () => { throw { status: 400, data: { message: 'Token expired' } }; } });
    renderInRouter(<ConfirmEmail />, '/confirm_email?v_token=expired');
    expect(await screen.findByRole('alert')).toHaveTextContent('Token expired');
    expect(boundary.dispatch).not.toHaveBeenCalled();
  });

  it('clears reset-link errors on edit and allows returning to sign-in', async () => {
    boundary.forgotPassword.mockReturnValue({ unwrap: async () => { throw new Error('Unavailable'); } });
    const toggle = vi.fn();
    render(<ForgotPassword onToggle={toggle} />);
    const email = screen.getByPlaceholderText('Enter email');
    fireEvent.change(email, { target: { value: 'buyer@example.test' } });
    fireEvent.click(screen.getByRole('button', { name: 'SEND RESET LINK' }));
    expect(await screen.findByRole('alert')).toBeVisible();
    fireEvent.change(email, { target: { value: 'new@example.test' } });
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByText('Back to Sign In'));
    expect(toggle).toHaveBeenCalledWith(true);
  });

  it.each([
    ['/reset_password', /missing its token/i],
    ['/reset_password?token=expired', /Token expired/]
  ])('explains why a password reset cannot complete from %s', async (path, error) => {
    boundary.resetPassword.mockReturnValue({ unwrap: async () => { throw { status: 400, data: { message: 'Token expired' } }; } });
    renderInRouter(<ResetPassword />, path);
    const password = screen.getByPlaceholderText('Enter new password');
    fireEvent.change(password, { target: { value: 'new-password' } });
    fireEvent.change(screen.getByPlaceholderText('Re-enter new password'), { target: { value: 'new-password' } });
    fireEvent.submit(password.closest('form')!);
    expect((await screen.findAllByRole('alert')).some((notice) => error.test(notice.textContent ?? ''))).toBe(true);
    expect(screen.queryByRole('link', { name: 'Continue to sign in' })).toBeNull();
  });

  it('verifies the URL token once under StrictMode and refreshes the auth user', async () => {
    const verified = { ...user, emailVerified: true };
    boundary.verifyEmail.mockReturnValue({ unwrap: async () => ({ message: 'Email verified.', user: verified }) });
    renderInRouter(<StrictMode><ConfirmEmail /></StrictMode>, '/confirm_email?v_token=test%2Ftoken');
    expect(await screen.findByRole('alert')).toHaveTextContent('Email verified.');
    expect(boundary.verifyEmail).toHaveBeenCalledExactlyOnceWith('test/token');
    expect(boundary.dispatch).toHaveBeenCalledWith(addAuthUser({ authInfo: verified }));
  });

  it('explains a missing verification token without contacting the API', () => {
    renderInRouter(<ConfirmEmail />, '/confirm_email');
    expect(screen.getByRole('alert')).toHaveTextContent(/verification link is missing its token/i);
    expect(boundary.verifyEmail).not.toHaveBeenCalled();
  });

  it('requests a password reset link and displays the success message', async () => {
    boundary.forgotPassword.mockReturnValue({ unwrap: async () => ({ message: 'Reset link sent.' }) });
    render(<ForgotPassword />);
    fireEvent.change(screen.getByPlaceholderText('Enter email'), { target: { value: 'buyer@example.test' } });
    fireEvent.click(screen.getByRole('button', { name: 'SEND RESET LINK' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Reset link sent.');
    expect(boundary.forgotPassword).toHaveBeenCalledWith('buyer@example.test');
  });

  it('submits matching new passwords with the URL token and returns the user to sign-in', async () => {
    boundary.resetPassword.mockReturnValue({ unwrap: async () => ({ message: 'Password reset.' }) });
    renderInRouter(<ResetPassword />, '/reset_password?token=test-token');
    fireEvent.change(screen.getByPlaceholderText('Enter new password'), { target: { value: 'new-password' } });
    fireEvent.change(screen.getByPlaceholderText('Re-enter new password'), { target: { value: 'new-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'RESET PASSWORD' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Password reset.');
    expect(boundary.resetPassword).toHaveBeenCalledWith({
      password: 'new-password', confirmPassword: 'new-password', token: 'test-token'
    });
    expect(screen.getByRole('link', { name: 'Continue to sign in' })).toHaveAttribute('href', '/');
    expect(screen.queryByPlaceholderText('Enter new password')).not.toBeInTheDocument();
  });
});
