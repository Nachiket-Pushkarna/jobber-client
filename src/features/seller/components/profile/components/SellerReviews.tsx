import GigViewReviews from 'src/features/gigs/components/view/components/GigViewLeft/GigViewReviews';
import { useGetReviewsBySellerIdQuery } from 'src/features/order/services/review.service';

const SellerReviews = ({ sellerId }: { sellerId?: string }) => {
  const { currentData, isLoading, isError } = useGetReviewsBySellerIdQuery(sellerId ?? '', {
    skip: !sellerId
  });

  if (isLoading) return <p role="status">Loading reviews…</p>;
  if (isError) return <p role="alert">Could not load seller reviews.</p>;
  if (!currentData?.reviews?.length) return <p>No reviews yet.</p>;

  return <GigViewReviews showRatings={false} reviews={currentData.reviews} hasFetchedReviews />;
};

export default SellerReviews;
