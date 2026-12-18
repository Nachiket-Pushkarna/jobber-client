import { FC, ReactElement, useEffect, useState } from 'react';
import equal from 'react-fast-compare';
import { useParams } from 'react-router-dom';
import Breadcrumb from 'src/shared/breadcrumb/Breadcrumb';
import CircularPageLoader from 'src/shared/page-loader/CircularPageLoader';
import { IResponse } from 'src/shared/shared.interface';
import { showErrorToast, showSuccessToast } from 'src/shared/utils/utils.service';
import { RootState, useAppDispatch, useAppSelector } from 'src/store/store';
import { v4 as uuidv4 } from 'uuid';
import type { ISellerGig, ISellerDocument as SharedSellerDocument } from '@nachiket-pushkarna/jobber-shared';
import { ISellerDocument } from '../../interfaces/seller.interface';
import { addSeller } from '../../reducers/seller.reducer';
import { useUpdateSellerMutation } from '../../services/seller.service';
import ProfileHeader from './components/ProfileHeader';
import Button from 'src/shared/button/button';
import ProfileTabs from './components/ProfileTabs';
import SellerOverview from './components/SellerOverview';
import SellerReviews from './components/SellerReviews';
import { useGetGigsBySellerIdQuery } from 'src/features/gigs/services/gigs.service';
import GigCardDisplayItem from 'src/shared/gigs/GigCardDisplayItem';

const toProfileSeller = (seller: SharedSellerDocument): ISellerDocument => ({
  ...seller,
  _id: seller._id?.toString()
});

const CurrentSellerProfile: FC = (): ReactElement => {
  const seller = useAppSelector((state: RootState) => state.seller);
  const [sellerProfile, setSellerProfile] = useState<ISellerDocument>(() => toProfileSeller(seller));
  const [type, setType] = useState<string>('Overview');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(true);
  const { sellerId } = useParams();
  const dispatch = useAppDispatch();
  const [updateSeller, { isLoading }] = useUpdateSellerMutation();
  const { data, isSuccess: isSellerGigSuccess, isLoading: isSellerGigLoading } = useGetGigsBySellerIdQuery(`${sellerId}`);

  const isDataLoading: boolean = isSellerGigLoading && !isSellerGigSuccess

  const onUpdateSeller = async (): Promise<void> => {
    try {
      const response: IResponse = await updateSeller({ sellerId: `${sellerId}`, seller: sellerProfile }).unwrap();
      if (!response.seller) {
        throw new Error('Seller update response did not include a seller profile.');
      }
      dispatch(addSeller(response.seller));
      setSellerProfile(toProfileSeller(response.seller));
      setHasUnsavedChanges(false);
      showSuccessToast('Seller profile updated successfully.');
      console.log(response)
    } catch (error) {
      showErrorToast('Error updating profile.');
    }
  };

  useEffect(() => {
    const isEqual: boolean = equal(sellerProfile, seller);
    setHasUnsavedChanges(isEqual);
  }, [seller, sellerProfile]);

  return (
    <div className="relative w-full pb-6">
      <Breadcrumb breadCrumbItems={['Seller', `${seller.username}`]} />
      {isLoading  || isDataLoading  ? (
        <CircularPageLoader />
      ) : (
        <div className="container mx-auto px-2 md:px-0">
          <div className="my-2 flex h-8 justify-end md:h-10">
            {!hasUnsavedChanges && (
              <div>
                <Button
                  className="md:text-md rounded bg-sky-500 px-6 py-1 text-center text-sm font-bold text-white hover:bg-sky-400 focus:outline-none md:py-2"
                  label="Update"
                  onClick={onUpdateSeller}
                />
                &nbsp;&nbsp;
                <Button
                  className="md:text-md rounded bg-red-500 px-6 py-1 text-center text-sm font-bold text-white hover:bg-red-500 focus:outline-none md:py-2"
                  label="Cancel"
                  onClick={() => {
                    setHasUnsavedChanges(false);
                    setSellerProfile(toProfileSeller(seller));
                    dispatch(addSeller(seller));
                  }}
                />
              </div>
            )}
          </div>
          <ProfileHeader sellerProfile={sellerProfile} setSellerProfile={setSellerProfile} showHeaderInfo={true} showEditIcons={true} />
          <div className="my-4 cursor-pointer">
            <ProfileTabs type={type} setType={setType} />
          </div>
          <div className="flex flex-wrap bg-white">
            {type === 'Overview' && (
              <SellerOverview sellerProfile={sellerProfile} setSellerProfile={setSellerProfile} showEditIcons={true} />
            )}
            {type === 'Active Gigs' && (
              <div className="grid gap-x-6 pt-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {data?.gigs &&
                  data?.gigs.map((gig: ISellerGig) => (
                    <GigCardDisplayItem key={uuidv4()} gig={gig} linkTarget={false} showEditIcon={true} />
                  ))}
              </div>
            )}
            {type === 'Ratings & Reviews' && <SellerReviews sellerId={sellerId} />}
          </div>
        </div>
      )}
    </div>
  );
};

export default CurrentSellerProfile;
