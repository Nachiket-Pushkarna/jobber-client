import { FC, ReactElement, ReactNode, useEffect, useState } from 'react';
import Index from './index';
import { RootState, useAppDispatch, useAppSelector } from 'src/store/store';
import { useCheckCurrentUserQuery } from './auth/services/auth.service';
import { addAuthUser } from './auth/reducers/auth.reducer';
import { useGetCurrentBuyerByUsernameQuery } from './buyer/services/buyer.service';
import { applicationLogout, getDataFromLocalStorage, saveToSessionStorage } from 'src/shared/utils/utils.service';
import HomeHeader from 'src/shared/header/components/HomeHeader';
import Home from './home/components/Home';
import { NavigateFunction, useNavigate } from 'react-router-dom';
import { addBuyer } from './buyer/reducer/buyer.reducer';
import { useGetSellerByUsernameQuery } from './seller/services/seller.service';
import { addSeller } from './seller/reducers/seller.reducer';
import CircularPageLoader from 'src/shared/page-loader/CircularPageLoader';

const AppPage: FC = (): ReactElement => {
  const authUser = useAppSelector((state: RootState) => state.authUser);
  const appLogout = useAppSelector((state: RootState) => state.logout);
  const showCategoryContainer = useAppSelector((state: RootState) => state.showCategoryContainer);
  const [tokenIsValid, setTokenIsValid] = useState<boolean>(false);
  const { data, isError, isLoading, isFetching } = useCheckCurrentUserQuery();
  const dispatch = useAppDispatch();
  const navigate: NavigateFunction = useNavigate();
   const { data: buyerData, isLoading:isBuyerLoading } = useGetCurrentBuyerByUsernameQuery(undefined, { skip: authUser.id === null });
   const { data: sellerData, isLoading: isSellerLoading } = useGetSellerByUsernameQuery(`${authUser.username}`, {
    skip: authUser.id === null
  });

  const Layout = ({ backgroundColor = '#fff', children }: { backgroundColor?: string; children: ReactNode }): JSX.Element => (
    <div style={{ backgroundColor }} className="flex flex-grow">{children}</div>
  );

  useEffect(() => {
    if (data?.user && !appLogout) {
      setTokenIsValid(true);
      dispatch(addAuthUser({ authInfo: data.user }));
      saveToSessionStorage(JSON.stringify(true), JSON.stringify(data.user.username));
      const becomeASeller = getDataFromLocalStorage('becomeASeller');
        if (becomeASeller) {
          navigate('/seller_onboarding');
        }
    }
  }, [data, dispatch, appLogout]);

  useEffect(() => {
    if (sellerData?.seller) {
      dispatch(addSeller(sellerData.seller));
    }
  }, [sellerData, dispatch]);

  useEffect(() => {
    if (buyerData?.buyer) {
      dispatch(addBuyer(buyerData.buyer));
    }
  }, [buyerData, dispatch]);

  useEffect(() => {
    if (!isLoading && !isFetching && isError && authUser.id && !appLogout) {
      setTokenIsValid(false);
      applicationLogout(dispatch, navigate);
    }
  }, [isLoading, isFetching, isError, authUser.id, appLogout, dispatch, navigate]);

  if (!authUser) {
    return <Index />;
  }

  if (appLogout || (!tokenIsValid && !authUser.id)) {
    return <Index />;
  }

  if (isBuyerLoading || isSellerLoading) {
    return <CircularPageLoader />;
  }

  return (
    <>
      <HomeHeader showCategoryContainer={showCategoryContainer} />
      <Layout backgroundColor="#ffffff">
        <Home />
      </Layout>
    </>
  );
};

export default AppPage;
