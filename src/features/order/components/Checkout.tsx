import { Elements } from '@stripe/react-stripe-js';
import { loadStripe, StripeElementsOptions } from '@stripe/stripe-js';
import { FC, ReactElement, useEffect, useMemo, useState } from 'react';
import { FaCog, FaRegClock, FaRegMoneyBillAlt } from 'react-icons/fa';
import { useLocation, useParams, useSearchParams } from 'react-router-dom';
import { ISellerGig } from 'src/features/gigs/interfaces/gig.interface';
import { useGetGigByIdQuery } from 'src/features/gigs/services/gigs.service';
import { IResponse } from 'src/shared/shared.interface';
import { saveToLocalStorage, showErrorToast } from 'src/shared/utils/utils.service';
import { useAppSelector } from 'src/store/store';

import { IOffer } from '../interfaces/order.interface';
import { useCreateOrderIntentMutation } from '../services/order.service';
import CheckoutForm from './checkout-form/CheckoutForm';

const Checkout: FC = (): ReactElement => {
  const stripePromise = useMemo(() => loadStripe(import.meta.env.VITE_STRIPE_KEY), []);
  const [paymentIntent, setPaymentIntent] = useState<{ checkoutKey: string; clientSecret: string }>();
  const { gigId } = useParams<string>();
  const authUser = useAppSelector((state) => state.authUser);
  const [searchParams] = useSearchParams({});
  const { state } = useLocation();
  const navigationGig = state as ISellerGig | null;
  const offerParam = searchParams.get('offer');
  const offer = useMemo<IOffer | null>(() => {
    if (!offerParam) return null;
    try {
      const parsed = JSON.parse(offerParam) as IOffer | null;
      return parsed && Number.isFinite(parsed.price) && parsed.price > 0 ? parsed : null;
    } catch {
      return null;
    }
  }, [offerParam]);
  const { currentData, isFetching } = useGetGigByIdQuery(gigId ?? '', {
    skip: !gigId || !offer || Boolean(navigationGig)
  });
  const gig = navigationGig ?? currentData?.gig;
  const isOwnGig = Boolean(
    (gig?.username && gig.username.toLowerCase() === authUser.username?.toLowerCase()) ||
    (gig?.email && gig.email.toLowerCase() === authUser.email?.toLowerCase())
  );
  const canCreateIntent = Boolean(gig && authUser.username && !isOwnGig);
  const checkoutKey = JSON.stringify([gigId, offerParam, authUser.email]);
  const clientSecret = paymentIntent?.checkoutKey === checkoutKey ? paymentIntent.clientSecret : '';
  const [createOrderIntent] = useCreateOrderIntentMutation();

  useEffect(() => {
    if (!canCreateIntent || !gigId || !offer) return;
    let active = true;

    const createBuyerOrderIntent = async (): Promise<void> => {
      try {
        const response: IResponse = await createOrderIntent({ gigId, price: offer.price }).unwrap();
        if (!active) return;
        setPaymentIntent({ checkoutKey, clientSecret: `${response.clientSecret}` });
        saveToLocalStorage('paymentIntentId', JSON.stringify(`${response.paymentIntentId}`));
      } catch {
        if (active) showErrorToast('Error with checkout.');
      }
    };

    void createBuyerOrderIntent();
    return () => {
      active = false;
    };
  }, [canCreateIntent, checkoutKey, createOrderIntent, gigId, offer]);

  if (isOwnGig) {
    return <div className="container mx-auto p-4">You cannot buy your own gig.</div>;
  }

  if (!gigId || !offer) {
    return <div className="container mx-auto p-4">Checkout details are missing or invalid. Reopen checkout from the gig or offer.</div>;
  }

  if (!gig) {
    return <div className="container mx-auto p-4">{isFetching ? 'Loading gig…' : 'Could not load this gig. Reopen checkout from the gig or offer.'}</div>;
  }

  const serviceFee: number = offer.price < 50 ? (5.5 / 100) * offer.price + 2 : (5.5 / 100) * offer.price;
  const options = { clientSecret } as StripeElementsOptions;

  return (
    <div className="container mx-auto h-screen">
      <div className="flex flex-wrap">
        <div className="w-full p-4 lg:w-2/3 order-last lg:order-first">
          <div className="border border-grey">
            <div className="text-xl font-medium mb-3 pt-3 pb-4 px-4">
              <span>Payment</span>
            </div>
            {clientSecret && (
              <Elements options={options} key={clientSecret} stripe={stripePromise}>
                <CheckoutForm gigId={`${gigId}`} offer={offer} />
              </Elements>
            )}
          </div>
        </div>

        <div className="w-full p-4 lg:w-1/3">
          <div className="border border-grey mb-8">
            <div className="pt-3 pb-4 px-4 mb-2 flex flex-col border-b md:flex-row">
              <img className="object-cover w-20 h-11" src={gig.coverImage} alt="Gig Cover Image" />
              <h4 className="font-bold text-sm text-[#161c2d] mt-2 md:pl-4 md:mt-0">{gig.title}</h4>
            </div>
            <ul className="list-none mb-0">
              <li className="flex px-4 pt-1 pb-3 border-b border-grey">
                <div className="font-normal text-sm">{gig.description}</div>
              </li>
              <li className="flex justify-between px-4 pt-2 pb-2">
                <div className="text-sm font-normal flex gap-2">
                  <FaRegClock className="self-center" /> Expected delivery time
                </div>
                <span className="text-sm">
                  {offer.deliveryInDays} day{offer.deliveryInDays > 1 ? 's' : ''}
                </span>
              </li>
              <li className="flex justify-between px-4 pt-2 pb-2">
                <div className="text-sm font-normal flex gap-2">
                  <FaRegMoneyBillAlt className="self-center" /> Price
                </div>
                <span className="text-sm">${offer.price}</span>
              </li>
              <li className="flex justify-between px-4 pt-2 pb-2">
                <div className="text-sm font-normal flex gap-2">
                  <FaCog className="self-center" /> Service fee
                </div>
                <span className="text-sm">${serviceFee.toFixed(2)}</span>
              </li>
              <div className="border-b border-grey" />
              <li className="flex justify-between px-4 py-4">
                <div className="text-sm md:text-base font-semibold flex gap-2">
                  <FaCog className="self-center" /> Total
                </div>
                <span className="text-sm md:text-base font-semibold">${offer.price + serviceFee}</span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Checkout;
