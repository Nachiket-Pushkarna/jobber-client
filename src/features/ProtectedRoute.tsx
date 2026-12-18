import { FC, ReactElement, ReactNode, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import HomeHeader from 'src/shared/header/components/HomeHeader';
import { applicationLogout, saveToSessionStorage } from 'src/shared/utils/utils.service';
import { RootState, useAppDispatch, useAppSelector } from 'src/store/store';

import { addBuyer } from './buyer/reducer/buyer.reducer';
import { useGetCurrentBuyerByUsernameQuery } from './buyer/services/buyer.service';
import { addAuthUser } from './auth/reducers/auth.reducer';
import { useCheckCurrentUserQuery } from './auth/services/auth.service';

export interface IProtectedRouteProps {
  children: ReactNode;
  showHomeHeader?: boolean;
}

const ProtectedRoute: FC<IProtectedRouteProps> = ({ children, showHomeHeader = true }): ReactElement => {
  const authUser = useAppSelector((state: RootState) => state.authUser);
  const showCategoryContainer = useAppSelector((state: RootState) => state.showCategoryContainer);
  const header = useAppSelector((state: RootState) => state.header);
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { data, error, isError, refetch } = useCheckCurrentUserQuery();
  const status = error && 'status' in error ? error.status : undefined;
  const sessionRejected = status === 401 || status === 403;
  const currentUser = isError ? undefined : data?.user;
  const logoutStarted = useRef(false);
  const { data: buyerData } = useGetCurrentBuyerByUsernameQuery(undefined, {
    skip: !currentUser || authUser.id === null
  });

  useEffect(() => {
    if (currentUser) {
      dispatch(addAuthUser({ authInfo: currentUser }));
      saveToSessionStorage(JSON.stringify(true), JSON.stringify(currentUser.username));
    }
  }, [currentUser, dispatch]);

  useEffect(() => {
    if (sessionRejected && !logoutStarted.current) {
      logoutStarted.current = true;
      applicationLogout(dispatch, navigate);
    }
  }, [sessionRejected, dispatch, navigate]);

  useEffect(() => {
    if (buyerData?.buyer) {
      dispatch(addBuyer(buyerData.buyer));
    }
  }, [buyerData, dispatch]);

  if (sessionRejected || logoutStarted.current) {
    return <></>;
  }

  if (!currentUser) {
    return isError ? (
      <div role="alert" className="p-4">
        Could not verify your session.{' '}
        <button type="button" className="text-sky-600 underline" onClick={() => void refetch()}>Try again</button>
      </div>
    ) : <div role="status" className="p-4">Checking your session…</div>;
  }

  return (
    <>
      {showHomeHeader && header === 'home' && (
        <HomeHeader showCategoryContainer={showCategoryContainer} />
      )}
      {children}
    </>
  );
};

export default ProtectedRoute;
