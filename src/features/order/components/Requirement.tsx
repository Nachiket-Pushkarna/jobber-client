import { BlobProvider } from '@react-pdf/renderer';
import { ISellerGig } from '@nachiket-pushkarna/jobber-shared';
import { ChangeEvent, FC, ReactElement, useRef, useState } from 'react';
import { NavigateFunction, useNavigate, useParams } from 'react-router';
import { useSearchParams } from 'react-router-dom';
import { useGetCurrentBuyerByUsernameQuery } from 'src/features/buyer/services/buyer.service';
import { useGetGigByIdQuery } from 'src/features/gigs/services/gigs.service';

import TextAreaInput from 'src/shared/inputs/TextAreaInput';
import { IResponse } from 'src/shared/shared.interface';
import { TimeAgo } from 'src/shared/utils/timeago.utils';
import { deleteFromLocalStorage, generateRandomNumber, getDataFromLocalStorage, showErrorToast } from 'src/shared/utils/utils.service';
import { useAppSelector } from 'src/store/store';

import { OrderContext } from '../context/OrderContext';
import { IOffer, IOrderDocument, IOrderInvoice } from '../interfaces/order.interface';
import { useCreateOrderMutation } from '../services/order.service';
import Invoice from './Invoice/Invoice';
import Button from 'src/shared/button/button';

const Requirement: FC = (): ReactElement => {
  const authUser = useAppSelector((state) => state.authUser);
  const [requirement, setRequirement] = useState<string>('');
  const [submitError, setSubmitError] = useState('');
  const { gigId } = useParams<string>();
  const [searchParams] = useSearchParams({});
  const gigRef = useRef<ISellerGig>();
  const placeholder = 'https://placehold.co/330x220?text=Placeholder';
  const offer: IOffer = JSON.parse(`${searchParams.get('offer')}`);
  const order_date = `${searchParams.get('order_date')}`;
  const serviceFee: number = offer.price < 50 ? (5.5 / 100) * offer.price + 2 : (5.5 / 100) * offer.price;
  const navigate: NavigateFunction = useNavigate();
  const [orderId] = useState(() => `JO${generateRandomNumber(11)}`);
  const [invoiceId] = useState(() => `JI${generateRandomNumber(11)}`);
  const { data, isSuccess, isFetching: isGigFetching } = useGetGigByIdQuery(gigId ?? '', { skip: !gigId });
  const { currentData: buyerData, isFetching: isBuyerFetching, refetch: refetchBuyer } =
    useGetCurrentBuyerByUsernameQuery(undefined, { refetchOnMountOrArgChange: true });
  const buyer = buyerData?.buyer;
  const [createOrder, { isLoading: isSubmitting }] = useCreateOrderMutation();

  if (isSuccess) {
    gigRef.current = data.gig;
  }
  const isOwnGig = Boolean(
    (gigRef.current?.username && gigRef.current.username.toLowerCase() === authUser.username?.toLowerCase()) ||
    (gigRef.current?.email && gigRef.current.email.toLowerCase() === authUser.email?.toLowerCase())
  );
  const buyerMatchesSession = Boolean(buyer?._id && authUser.email && buyer.email?.toLowerCase() === authUser.email.toLowerCase());
  const paymentIntentId = searchParams.get('payment_intent') ?? getDataFromLocalStorage('paymentIntentId');
  const hasPaymentIntent = typeof paymentIntentId === 'string' && /^pi_[a-zA-Z0-9]+$/.test(paymentIntentId);
  const checkoutIssue = isOwnGig
    ? 'You cannot start an order for your own gig.'
    : isGigFetching || isBuyerFetching
      ? 'Loading your checkout details…'
      : !gigRef.current?.sellerId
        ? 'We could not load this gig. Reload this page to try again.'
        : !buyerMatchesSession
          ? 'We could not verify your buyer profile for this session.'
          : !hasPaymentIntent
            ? 'This page is missing a payment reference.'
            : '';
  const orderInvoice: IOrderInvoice = {
    invoiceId,
    orderId,
    date: `${new Date()}`,
    buyerUsername: authUser.username ?? '',
    orderService: [
      {
        service: `${gigRef?.current?.title}`,
        quantity: 1,
        price: offer.price
      },
      {
        service: 'Service Fee',
        quantity: 1,
        price: serviceFee
      }
    ]
  };

  const startOrder = async (): Promise<void> => {
    if (checkoutIssue || isSubmitting || !buyer) return;
    setSubmitError('');
    try {
      const order: IOrderDocument = {
        offer: {
          gigTitle: offer.gigTitle,
          price: offer.price,
          description: offer.description,
          deliveryInDays: offer.deliveryInDays,
          oldDeliveryDate: offer.oldDeliveryDate,
          newDeliveryDate: offer.newDeliveryDate,
          accepted: true,
          cancelled: offer.cancelled
        },
        gigId: `${gigId}`,
        sellerId: `${gigRef?.current?.sellerId}`,
        sellerImage: `${gigRef?.current?.profilePicture}`,
        sellerUsername: `${gigRef?.current?.username}`,
        sellerEmail: `${gigRef?.current?.email}`,
        gigCoverImage: `${gigRef?.current?.coverImage}`,
        gigMainTitle: `${gigRef?.current?.title}`,
        gigBasicTitle: `${gigRef?.current?.basicTitle}`,
        gigBasicDescription: `${gigRef?.current?.basicDescription}`,
        buyerId: `${buyer._id}`,
        buyerUsername: `${buyer.username}`,
        buyerImage: `${buyer.profilePicture}`,
        buyerEmail: `${buyer.email}`,
        status: 'in progress',
        orderId,
        invoiceId,
        quantity: 1,
        dateOrdered: `${new Date()}`,
        price: offer.price,
        requirements: requirement,
        paymentIntent: `${paymentIntentId}`,
        events: {
          placeOrder: order_date, // this should be the date after successful payment
          requirements: `${new Date()}`,
          orderStarted: `${new Date()}`
        }
      };
      const response: IResponse = await createOrder(order).unwrap();
      navigate(`/orders/${orderId}/activities`, { state: response?.order });
      deleteFromLocalStorage('paymentIntentId');
    } catch (error) {
      const details = typeof error === 'object' && error && 'data' in error ? error.data : undefined;
      const message = typeof details === 'object' && details && 'message' in details && typeof details.message === 'string'
        ? details.message
        : 'Could not start your order. Check your orders before trying again.';
      setSubmitError(message);
      showErrorToast(message);
    }
  };

  return (
    <div className="container mx-auto lg:h-screen">
      <div className="flex flex-wrap">
        <div className="order-last w-full p-4 lg:order-first lg:w-2/3">
          <div className="mb-4 flex w-full flex-col flex-wrap bg-[#d4edda] p-4">
            <span className="text-base font-bold text-black lg:text-xl">Thank you for your purchase</span>
            <div className="flex gap-1">
              <BlobProvider
                document={
                  <OrderContext.Provider value={{ orderInvoice }}>
                    <Invoice />
                  </OrderContext.Provider>
                }
              >
                {({ url, loading, error }) => {
                  if (loading) return <span role="status">Preparing invoice…</span>;
                  if (error || !url) return <span>Could not prepare your invoice.</span>;

                  return (
                    <div className="flex flex-wrap gap-x-3 gap-y-1">
                      <a href={url} target="_blank" rel="noopener noreferrer" className="text-blue-700 underline">
                        View invoice
                      </a>
                      <a href={url} download={`${orderInvoice.invoiceId}.pdf`} className="text-blue-700 underline">
                        Download invoice
                      </a>
                    </div>
                  );
                }}
              </BlobProvider>
            </div>
          </div>
          <div className="border-grey border">
            <div className="mb-3 px-4 pb-2 pt-3">
              <span className="mb-3 text-base font-medium text-black md:text-lg lg:text-xl">
                Any information you would like the seller to know?
              </span>
              <p className="text-sm">Click the button to start the order.</p>
            </div>
            <div className="flex flex-col px-4 pb-4">
              <TextAreaInput
                rows={5}
                name="requirement"
                value={requirement}
                placeholder="Write a brief description..."
                className="border-grey mb-1 w-full rounded border p-3.5 text-sm font-normal text-gray-600 focus:outline-none"
                onChange={(event: ChangeEvent) => setRequirement((event.target as HTMLTextAreaElement).value)}
              />
              <Button
                className="mt-3 rounded bg-sky-500 px-6 py-3 text-center text-sm font-bold text-white hover:bg-sky-400 focus:outline-none md:px-4 md:py-2 md:text-base"
                label={isSubmitting ? 'Starting order…' : 'Start Order'}
                disabled={Boolean(checkoutIssue) || isSubmitting}
                onClick={startOrder}
              />
              {(checkoutIssue || submitError) && <p role="status" className="mt-2 text-sm text-gray-700">{checkoutIssue || submitError}</p>}
              {!isOwnGig && !isBuyerFetching && !buyerMatchesSession && (
                <button type="button" onClick={() => void refetchBuyer()} className="mt-2 text-sm text-sky-700 underline">
                  Reload buyer profile
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="w-full p-4 lg:w-1/3">
          <div className="border-grey mb-8 border">
            <div className="mb-2 flex flex-col border-b md:flex-row">
              <img className="w-full object-cover" src={gigRef.current?.coverImage ?? placeholder} alt="Gig Cover Image" />
            </div>
            <ul className="mb-0 list-none">
              <li className="border-grey flex border-b px-4 pb-3 pt-1">
                <div className="text-sm font-normal">{offer.gigTitle}</div>
              </li>
              <li className="flex justify-between px-4 pb-2 pt-4">
                <div className="flex gap-2 text-sm font-normal">Status</div>
                <span className="rounded bg-orange-300 px-[5px] py-[2px] text-xs font-bold uppercase text-white">incomplete</span>
              </li>
              <li className="flex justify-between px-4 pb-2 pt-2">
                <div className="flex gap-2 text-sm font-normal">Order</div>
                <span className="text-sm">#{orderId}</span>
              </li>
              <li className="flex justify-between px-4 pb-2 pt-2">
                <div className="flex gap-2 text-sm font-normal">Order Date</div>
                <span className="text-sm">{TimeAgo.dayMonthYear(`${new Date()}`)}</span>
              </li>
              <li className="flex justify-between px-4 pb-2 pt-2">
                <div className="flex gap-2 text-sm font-normal">Quantity</div>
                <span className="text-sm">X 1</span>
              </li>
              <li className="flex justify-between px-4 pb-4 pt-2">
                <div className="flex gap-2 text-sm font-normal">Price</div>
                <span className="text-sm">${offer.price}</span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Requirement;
