import { FC, ReactElement, useState } from "react";
import { useParams } from "react-router-dom";
import { useGetOrdersByBuyerIdQuery } from "src/features/order/services/order.service";
import BuyerTable from "./BuyerTable";

const BUYER_GIG_STATUS = {
  ACTIVE: 'active',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
  IN_PROGRESS: 'in progress',
  DELIVERED: 'delivered'
};

const BuyerDashboard: FC = (): ReactElement => {
  const [type, setType] = useState<'active' | 'completed' | 'cancelled'>('active');
  const { buyerId } = useParams<string>();
  const { currentData, isFetching, isError, refetch } = useGetOrdersByBuyerIdQuery(buyerId ?? '', {
    skip: !buyerId
  });

  const orders = currentData?.orders ?? [];
  const activeOrders = orders.filter(({ status }) =>
    status.toLowerCase() === BUYER_GIG_STATUS.IN_PROGRESS || status.toLowerCase() === BUYER_GIG_STATUS.DELIVERED
  );
  const completedOrders = orders.filter(({ status }) => status.toLowerCase() === BUYER_GIG_STATUS.COMPLETED);
  const cancelledOrders = orders.filter(({ status }) => status.toLowerCase() === BUYER_GIG_STATUS.CANCELLED);
  const visibleOrders = { active: activeOrders, completed: completedOrders, cancelled: cancelledOrders }[type];

  return (
    <div className="container mx-auto mt-8 px-6 md:px-12 lg:px-6">
      <div className="flex flex-col flex-wrap">
        <div className="mb-8 px-4 text-xl font-semibold text-black md:px-0 md:text-2xl lg:text-4xl">Manage Orders</div>
        <div className="p-0">
          <ul
            className="flex w-full cursor-pointer list-none flex-col flex-wrap rounded-[2px] sm:flex-none sm:flex-row">
            <li className="inline-block py-3 uppercase" onClick={() => setType('active')}>
              <a href="#activeorders"
                className={`px-4 py-3 text-xs text-[#555555] no-underline sm:text-sm md:text-base ${type === BUYER_GIG_STATUS.ACTIVE ? 'pb-[15px] outline outline-1 outline-[#e8e8e8] sm:rounded-t-lg' : ''
                  }`}>
                Active{' '}
                <span
                  className="ml-1 rounded-[5px] bg-sky-500 px-[5px] py-[1px] text-xs font-medium text-white">
                  {activeOrders.length}
                </span>
              </a>
            </li>
            <li className="inline-block py-3 uppercase" onClick={() => setType('completed')}>
              <a href="#activeorders"
                className={`px-4 py-3 text-xs text-[#555555] no-underline sm:text-sm md:text-base ${type === BUYER_GIG_STATUS.COMPLETED ? 'pb-[15px] outline outline-1 outline-[#e8e8e8] sm:rounded-t-lg' : ''
                  }`}>
                Completed{' '}
                <span
                  className="ml-1 rounded-[5px] bg-sky-500 px-[5px] py-[1px] text-xs font-medium text-white">
                  {completedOrders.length}
                </span>
              </a>
            </li>
            <li className="inline-block py-3 uppercase" onClick={() => setType('cancelled')}>
              <a href="#activeorders"
                className={`px-4 py-3 text-xs text-[#555555] no-underline sm:text-sm md:text-base ${type === BUYER_GIG_STATUS.CANCELLED ? 'pb-[15px] outline outline-1 outline-[#e8e8e8] sm:rounded-t-lg' : ''
                  }`}>
                Cancelled{' '}
                <span
                  className="ml-1 rounded-[5px] bg-sky-500 px-[5px] py-[1px] text-xs font-medium text-white">
                  {cancelledOrders.length}
                </span>
              </a>
            </li>
          </ul>
        </div>
        <div id="activeorders">
          {!buyerId ? (
            <p>Buyer profile is missing from this URL.</p>
          ) : isError ? (
            <p role="alert">
              Could not load your orders.{' '}
              <button type="button" className="text-sky-700 underline" onClick={() => void refetch()}>Try again</button>
            </p>
          ) : isFetching && !currentData ? (
            <p role="status">Loading orders…</p>
          ) : (
            <BuyerTable type={type} orders={visibleOrders} orderTypes={visibleOrders.length} />
          )}
        </div>
      </div>
    </div>
  )
}

export default BuyerDashboard;

