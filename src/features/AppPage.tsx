import { FC, ReactElement, useCallback, useEffect, useState } from 'react';
import Index from './index';
import { RootState, useAppDispatch, useAppSelector } from 'src/store/store';
import { useCheckCurrentUserQuery } from './auth/services/auth.service';
import { addAuthUser } from './auth/reducers/auth.reducer';
import { applicationLogout, saveToSessionStorage } from 'src/shared/utils/utils.service';
import HomeHeader from 'src/shared/header/components/HomeHeader';
import Home from './home/components/Home';
import { NavigateFunction, useNavigate } from 'react-router-dom';

const AppPage: FC = (): ReactElement => {
  const authUser = useAppSelector((state: RootState) => state.authUser);
  const appLogout = useAppSelector((state: RootState) => state.logout);
  const showCategoryContainer = useAppSelector((state: RootState) => state.showCategoryContainer);
  const [tokenIsValid, setTokenIsValid] = useState<boolean>(false);
  const { data, isError } = useCheckCurrentUserQuery();
  const dispatch = useAppDispatch();
  const navigate: NavigateFunction = useNavigate();

  const checkUser = useCallback(async () => {
    try {
      if (data && data.user && !appLogout) {
        setTokenIsValid(true);
        dispatch(addAuthUser({ authInfo: data.user }));
        //dispatch buyer info
        //dispatch seller info
        saveToSessionStorage(JSON.stringify(true), JSON.stringify(authUser.username));
      }
    } catch (error) {
      console.log(error);
    }
  }, [data, dispatch, appLogout, authUser.username]);

  const logoutUser = useCallback(async () => {
    if ((!data && appLogout) || isError) {
      setTokenIsValid(false);
      applicationLogout(dispatch, navigate);
    }
  }, [data, dispatch, navigate, appLogout, isError]);

  useEffect(() => {
    checkUser();
    logoutUser();
  }, [checkUser])

  if (!authUser) {
    return <Index />;
  }

  if (!tokenIsValid && !authUser.id) {
    return <Index />;
  }

  return (
    <>
      <HomeHeader showCategoryContainer={showCategoryContainer} />
      <Home />
    </>
  );
};

export default AppPage;
