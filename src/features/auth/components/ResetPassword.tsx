import { ChangeEvent, FC, FormEvent, ReactElement, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Alert from 'src/shared/alert/Alert';
import Button from 'src/shared/button/button';
import TextInput from 'src/shared/inputs/TextInput';
import ModalBg from 'src/shared/modals/ModalBg';
import { IResponse } from 'src/shared/shared.interface';

import { useAuthSchema } from '../hooks/useAuthSchema';
import { AUTH_FETCH_STATUS, IResetPassword } from '../interfaces/auth.interface';
import { resetPasswordSchema } from '../schemes/auth.schema';
import { useResetPasswordMutation } from '../services/auth.service';
import { getAuthErrorMessage } from '../utils/getAuthErrorMessage';

const ResetPassword: FC = (): ReactElement => {
  const [alertMessage, setAlertMessage] = useState<string>('');
  const [userInfo, setUserInfo] = useState<IResetPassword>({
    password: '',
    confirmPassword: ''
  });
  const [status, setStatus] = useState<string>(AUTH_FETCH_STATUS.IDLE);
  const [schemaValidation, validationErrors] = useAuthSchema({ schema: resetPasswordSchema, userInfo });
  const [searchParams] = useSearchParams({});
  const [resetPassword, { isLoading }] = useResetPasswordMutation();
  const token = searchParams.get('token');

  const onResetPassword = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (!token) {
      setStatus(AUTH_FETCH_STATUS.ERROR);
      setAlertMessage('This password reset link is missing its token. Request a new link.');
      return;
    }

    try {
      const isValid: boolean = await schemaValidation();
      if (isValid) {
        const result: IResponse = await resetPassword({
          password: userInfo.password,
          confirmPassword: userInfo.confirmPassword,
          token
        }).unwrap();
        setAlertMessage(`${result.message}`);
        setStatus(AUTH_FETCH_STATUS.SUCCESS);
        setUserInfo({ password: '', confirmPassword: '' });
      }
    } catch (error: unknown) {
      setStatus(AUTH_FETCH_STATUS.ERROR);
      setAlertMessage(getAuthErrorMessage(error, 'Could not reset your password. The link may have expired.'));
    }
  };

  return (
    <ModalBg>
      <div className="flex min-h-screen items-center justify-center overflow-y-auto px-4 py-8">
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-password-title"
          className="relative w-full max-w-md rounded-lg bg-white p-6 shadow-xl"
        >
          <Link
            to="/"
            aria-label="Close reset password dialog"
            className="absolute right-4 top-3 text-2xl leading-none text-gray-500 hover:text-gray-800"
          >
            &times;
          </Link>
          <h2 id="reset-password-title" className="mb-2 text-center text-xl font-bold text-gray-900 md:text-2xl">
            Reset your password
          </h2>
          <p className="mb-5 text-center text-sm text-gray-600">
            Choose a new password for the account linked to this reset email.
          </p>

          {!token && <Alert type={AUTH_FETCH_STATUS.ERROR} message="This password reset link is invalid or missing its token. Request a new link." />}
          {validationErrors.length > 0 && <Alert type={AUTH_FETCH_STATUS.ERROR} message={validationErrors.join(' ')} />}
          {alertMessage && <Alert type={status} message={alertMessage} />}

          {status === AUTH_FETCH_STATUS.SUCCESS ? (
            <Link to="/" className="mt-4 block w-full rounded bg-sky-500 px-6 py-3 text-center font-bold text-white hover:bg-sky-400">
              Continue to sign in
            </Link>
          ) : (
            <form onSubmit={onResetPassword} className="mt-4 space-y-4">
              <div>
                <label htmlFor="password" className="text-sm font-bold leading-tight tracking-normal text-gray-800">
                  New password
                </label>
                <TextInput
                  id="password"
                  name="password"
                  type="password"
                  value={userInfo.password}
                  className="flex h-10 w-full items-center rounded border border-gray-300 pl-3 text-sm font-normal text-gray-600 focus:border focus:border-sky-500/50 focus:outline-none"
                  placeholder="Enter new password"
                  onChange={(event: ChangeEvent) => {
                    setUserInfo({ ...userInfo, password: (event.target as HTMLInputElement).value });
                  }}
                />
              </div>
              <div>
                <label htmlFor="confirmPassword" className="text-sm font-bold leading-tight tracking-normal text-gray-800">
                  Confirm new password
                </label>
                <TextInput
                  id="confirmPassword"
                  name="confirmPassword"
                  type="password"
                  value={userInfo.confirmPassword}
                  className="flex h-10 w-full items-center rounded border border-gray-300 pl-3 text-sm font-normal text-gray-600 focus:border focus:border-sky-500/50 focus:outline-none"
                  placeholder="Re-enter new password"
                  onChange={(event: ChangeEvent) => {
                    setUserInfo({ ...userInfo, confirmPassword: (event.target as HTMLInputElement).value });
                  }}
                />
              </div>
              <Button
                type="submit"
                disabled={!token || !userInfo.password || !userInfo.confirmPassword || isLoading}
                className={`text-md block w-full cursor-pointer rounded bg-sky-500 px-8 py-2 text-center font-bold text-white hover:bg-sky-400 focus:outline-none ${
                  !token || !userInfo.password || !userInfo.confirmPassword || isLoading ? 'cursor-not-allowed' : 'cursor-pointer'
                }`}
                label={`${isLoading ? 'RESET PASSWORD IN PROGRESS...' : 'RESET PASSWORD'}`}
              />
            </form>
          )}
        </section>
      </div>
    </ModalBg>
  );
};

export default ResetPassword;
