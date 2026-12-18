import { FC, ReactElement } from 'react';
import HomeSlider from './HomeSlider';
import HomeGigsView from './HomeGigsView';
import FeaturedExperts from './FeaturedExperts';
import type { ISellerDocument, ISellerGig as ISharedSellerGig } from '@nachiket-pushkarna/jobber-shared';
import type { ISellerGig as ILocalSellerGig } from 'src/features/gigs/interfaces/gig.interface';
import { lowerCase } from 'src/shared/utils/utils.service';
import { useGetRandomSellersQuery } from 'src/features/seller/services/seller.service';
import { useGetGigsByCategoryQuery, useGetTopRatedGigsByCategoryQuery } from 'src/features/gigs/services/gigs.service';
import { RootState, useAppSelector } from 'src/store/store';
import TopGigsView from 'src/shared/gigs/TopGigsView';

const Home: FC = ():ReactElement => {
  const authUser = useAppSelector((state: RootState) => state.authUser);
  const { data, isSuccess } = useGetRandomSellersQuery('10');
  const { data: categoryData, isSuccess: isCategorySuccess } = useGetGigsByCategoryQuery(`${authUser.username}`);
  const { data: topGigsData, isSuccess: isTopGigsSuccess } = useGetTopRatedGigsByCategoryQuery(`${authUser.username}`);
  let sellers: ISellerDocument[] = [];
  let categoryGigs: ISharedSellerGig[] = [];
  let topGigs: ILocalSellerGig[] = [];
    if (isSuccess) {
    sellers = data.sellers as ISellerDocument[];
  }
    if (isCategorySuccess) {
    categoryGigs = categoryData.gigs ?? [];
  }
  if (isTopGigsSuccess) {
    topGigs = (topGigsData.gigs ?? []).map((gig: ISharedSellerGig): ILocalSellerGig => ({
      ...gig,
      _id: gig._id?.toString(),
      id: gig.id?.toString(),
      sellerId: gig.sellerId?.toString()
    }));
  }
  return (
    <div className="m-auto px-6 w-screen relative min-h-screen xl:container md:px-12 lg:px-6">
      <HomeSlider />
      {topGigs.length > 0 && (
        <TopGigsView
          gigs={topGigs}
          title="Top rated services in"
          subTitle={`Highest rated talents for all your ${lowerCase(topGigs[0].categories)} needs.`}
          category={topGigs[0].categories}
          width="w-72"
          type="home"
        />
      )}
      {categoryGigs.length > 0 && (
        <HomeGigsView gigs={categoryGigs} title="Because you viewed a gig on" subTitle="" category={categoryGigs[0].categories} />
      )}
      <FeaturedExperts sellers={sellers} />
    </div>
  )    
};

export default Home;
