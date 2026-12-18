import { FC, ReactElement, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Alert from 'src/shared/alert/Alert';
import { IResponse } from 'src/shared/shared.interface';
import { useAppDispatch } from 'src/store/store';

import { AUTH_FETCH_STATUS } from '../interfaces/auth.interface';
import { addAuthUser } from '../reducers/auth.reducer';
import { useVerifyEmailMutation } from '../services/auth.service';
import { getAuthErrorMessage } from '../utils/getAuthErrorMessage';

const ConfirmEmail: FC = (): ReactElement => {
  const [alertMessage, setAlertMessage] = useState<string>('');
  const [status, setStatus] = useState<string>(AUTH_FETCH_STATUS.IDLE);
  const [searchParams] = useSearchParams({});
  const dispatch = useAppDispatch();
  const [verifyEmail, { isLoading }] = useVerifyEmailMutation();
  const requestStarted = useRef<boolean>(false);
  const token = searchParams.get('v_token');

  useEffect(() => {
    if (requestStarted.current) return;
    requestStarted.current = true;

    if (!token) {
      setStatus(AUTH_FETCH_STATUS.ERROR);
      setAlertMessage('This verification link is missing its token. Request a new verification email.');
      return;
    }

    const confirmEmail = async (): Promise<void> => {
      try {
        const result: IResponse = await verifyEmail(token).unwrap();
        setAlertMessage(result.message ?? 'Email verified successfully.');
        setStatus(AUTH_FETCH_STATUS.SUCCESS);
        if (result.user) {
          dispatch(addAuthUser({ authInfo: result.user }));
        }
      } catch (error: unknown) {
        setStatus(AUTH_FETCH_STATUS.ERROR);
        setAlertMessage(getAuthErrorMessage(error, 'This verification link is invalid or has expired.'));
      }
    };

    void confirmEmail();
  }, [dispatch, token, verifyEmail]);

  return (
    <div className="container mx-auto flex flex-col items-center justify-center px-6 py-8 mt-20 lg:py-0">
      {isLoading && <p role="status" className="text-gray-600">Verifying your email…</p>}
      {alertMessage && <div className="w-11/12 max-w-lg"><Alert type={status} message={alertMessage} /></div>}
      <Link
        to="/"
        className="rounded bg-sky-500 px-6 py-3 mt-5 text-center text-sm font-bold text-white hover:bg-sky-400 focus:outline-none md:px-4 md:py-2 md:text-base"
      >
        Continue to Home
      </Link>
    </div>
  );
};

export default ConfirmEmail;
