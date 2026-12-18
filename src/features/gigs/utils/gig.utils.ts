import type { ISellerGig as SharedSellerGig } from '@nachiket-pushkarna/jobber-shared';

import type { ISellerGig } from '../interfaces/gig.interface';

export const toLocalGig = (gig: SharedSellerGig): ISellerGig => ({
  ...gig,
  _id: gig._id?.toString(),
  id: gig.id?.toString(),
  sellerId: gig.sellerId?.toString()
});
