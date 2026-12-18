import { FC, ReactElement, useState } from 'react';
import { useParams } from 'react-router-dom';
import Breadcrumb from 'src/shared/breadcrumb/Breadcrumb';
import CircularPageLoader from 'src/shared/page-loader/CircularPageLoader';
import { useGetSellerByIdQuery } from '../../services/seller.service';
import ProfileHeader from './components/ProfileHeader';
import ProfileTabs from './components/ProfileTabs';
import SellerOverview from './components/SellerOverview';
import SellerReviews from './components/SellerReviews';
import { ISellerGig } from '@nachiket-pushkarna/jobber-shared';
import GigCardDisplayItem from 'src/shared/gigs/GigCardDisplayItem';
import { useGetGigsBySellerIdQuery } from 'src/features/gigs/services/gigs.service';


const SellerProfile: FC = (): ReactElement => {
  const [type, setType] = useState<string>('Overview');
  const { sellerId } = useParams();
  const { data: sellerData, isLoading: isSellerLoading, isSuccess: isSellerSuccess } = useGetSellerByIdQuery(`${sellerId}`);
  const sellerProfile = sellerData?.seller
    ? { ...sellerData.seller, _id: sellerData.seller._id?.toString() }
    : undefined;
  const { data: gigData, isLoading: isSellerGigLoading, isError: isSellerGigError } = useGetGigsBySellerIdQuery(sellerId ?? '', {
    skip: !sellerId
  });
  const isLoading: boolean = isSellerLoading && !isSellerSuccess;

  return (
    <div className="relative w-full pb-6">
      <Breadcrumb breadCrumbItems={['Seller', `${sellerData && sellerData.seller ? sellerData.seller.username : ''}`]} />
      {isLoading ? (
        <CircularPageLoader />
      ) : (
        <div className="container mx-auto px-2 md:px-0">
          <ProfileHeader sellerProfile={sellerProfile} showHeaderInfo={true} showEditIcons={false} />
          <div className="my-4 cursor-pointer">
            <ProfileTabs type={type} setType={setType} />
          </div>

          <div className="flex flex-wrap bg-white">
            {type === 'Overview' && <SellerOverview sellerProfile={sellerProfile} showEditIcons={false} />}
            {type === 'Active Gigs' && (
              <div className="w-full pt-6">
                {isSellerGigLoading && <p className="text-center text-gray-600">Loading active gigs...</p>}
                {isSellerGigError && (
                  <p className="text-center text-red-600" role="alert">
                    Could not load this seller&apos;s active gigs. Please try again.
                  </p>
                )}
                {!isSellerGigLoading && !isSellerGigError && (gigData?.gigs?.length ?? 0) === 0 && (
                  <p className="text-center text-gray-600">This seller has no active gigs yet.</p>
                )}
                {!isSellerGigLoading && !isSellerGigError && (gigData?.gigs?.length ?? 0) > 0 && (
                  <div className="grid gap-x-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                    {gigData?.gigs?.map((gig: ISellerGig) => (
                      <GigCardDisplayItem key={String(gig.id ?? gig._id)} gig={gig} linkTarget={false} showEditIcon={false} />
                    ))}
                  </div>
                )}
              </div>
            )}
            {type === 'Ratings & Reviews' && <SellerReviews sellerId={sellerId} />}
          </div>
        </div>
      )}
    </div>
  );
};

export default SellerProfile;
