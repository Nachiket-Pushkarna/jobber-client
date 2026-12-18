import { FC, ReactElement } from 'react';
import { Outlet, useParams } from 'react-router-dom';
import { ISellerGig } from 'src/features/gigs/interfaces/gig.interface';
import { useGetGigsBySellerIdQuery, useGetSellerPausedGigsQuery } from 'src/features/gigs/services/gigs.service';
import { useGetOrdersBySellerIdQuery } from 'src/features/order/services/order.service';

import { ISellerDocument, SellerContextType } from '../../interfaces/seller.interface';
import { useGetSellerByIdQuery } from '../../services/seller.service';
import DashboardHeader from 'src/shared/header/components/DashBoard';

const Seller: FC = (): ReactElement => {
  const { sellerId } = useParams<string>();
  const { data, isSuccess } = useGetSellerByIdQuery(`${sellerId}`);
  const { data: sellerGigs, isSuccess: isSellerGigsSuccess } = useGetGigsBySellerIdQuery(`${sellerId}`);
  const { data: sellerPausedGigs, isSuccess: isSellerPausedGigsSuccess } = useGetSellerPausedGigsQuery(`${sellerId}`);
  const { currentData: sellerOrders, isFetching: isOrdersLoading, isError: isOrdersError } =
    useGetOrdersBySellerIdQuery(sellerId ?? '', { skip: !sellerId, refetchOnMountOrArgChange: true });
  let gigs: ISellerGig[] = [];
  let pausedGigs: ISellerGig[] = [];
  let seller: ISellerDocument | undefined = undefined;

  if (isSuccess) {
    seller = data?.seller as ISellerDocument;
  }

  if (isSellerGigsSuccess) {
    gigs = sellerGigs?.gigs as ISellerGig[];
  }

  if (isSellerPausedGigsSuccess) {
    pausedGigs = sellerPausedGigs?.gigs as ISellerGig[];
  }

  const context: SellerContextType = {
    seller: seller ?? null,
    gigs,
    pausedGigs,
    orders: sellerOrders?.orders ?? [],
    isOrdersLoading: isOrdersLoading && !sellerOrders,
    isOrdersError
  };

  return (
    <div className="relative w-screen">
      <DashboardHeader />
      <div className="m-auto px-6 w-screen xl:container md:px-12 lg:px-6 relative min-h-screen">
        <Outlet context={context} />
      </div>
    </div>
  );
};

export default Seller;
