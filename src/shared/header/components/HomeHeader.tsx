import { FC, ReactElement, useRef, useState } from 'react'
import { FaAngleLeft, FaAngleRight, FaBars, FaRegEnvelope, FaTimes } from 'react-icons/fa'
import { Link } from 'react-router-dom'
import Button from 'src/shared/button/button'
import { categories, lowerCase, replaceSpacesWithDash, showErrorToast, showSuccessToast } from 'src/shared/utils/utils.service'
import { IHomeHeaderProps } from '../interfaces/header.interface'
import {  RootState, useAppDispatch, useAppSelector } from 'src/store/store'
import Banner from 'src/shared/banner/Banner'
import { IResponse } from 'src/shared/shared.interface'
import { addAuthUser } from 'src/features/auth/reducers/auth.reducer'
import { useResendEmailMutation } from 'src/features/auth/services/auth.service'
import { updateHeader } from '../reducers/header.reducer'
import { updateCategoryContainer } from '../reducers/category.reducer'
import HeaderSearchInput from './HeaderSearchInput'
import MobileHeaderSearchInput from './MobileHeaderSearchInput'
import { Popover } from '@headlessui/react'
import { v4 as uuidv4 } from 'uuid';
import SettingsDropdown from './SettingsDropdown'
import HomeHeaderSideBar from './mobile/HomeHeaderSideBar'
import MessageDropdown from './MessageDropDown'
import NotificationBell from './NotificationBell'


const HomeHeader: FC<IHomeHeaderProps> = ({ showCategoryContainer }): ReactElement => {

  const [openSidebar, setOpenSidebar] = useState<boolean>(false);

  const navElement = useRef<HTMLDivElement | null>(null);



  const authUser = useAppSelector((state: RootState) => state.authUser);
  const logout = useAppSelector((state: RootState) => state.logout);
  const buyer = useAppSelector((state: RootState) => state.buyer);
  const seller = useAppSelector((state: RootState) => state.seller);
  const notification = useAppSelector((state: RootState) => state.notification);
  const dispatch = useAppDispatch();
  const [resendEmail] = useResendEmailMutation();
  const hasSellerProfile = Boolean(buyer?.isSeller || seller?._id);
  const sellerId = seller?._id?.toString();
  const sellerDashboardUrl = sellerId
    ? `/${lowerCase(`${seller?.username ?? authUser.username}`)}/${sellerId}/seller_dashboard`
    : undefined;
  const ordersUrl = hasSellerProfile
    ? sellerDashboardUrl
    : buyer?._id ? `/users/${lowerCase(`${buyer.username}`)}/${buyer._id}/orders` : undefined;

  const onResendEmail = async (): Promise<void> => {
    try {
      const result: IResponse = await resendEmail({ userId: authUser.id as number, email: `${authUser.email}` }).unwrap();
      dispatch(addAuthUser({ authInfo: result.user }));
      showSuccessToast('Email sent successfully.');
    } catch (error) {
      showErrorToast('Error sending email.');
    }
  };

  const slideLeft = (): void => {
    if (navElement.current) {
      const maxScrollLeft = navElement.current.scrollWidth + navElement.current.clientWidth; // maximum scroll position
      navElement.current.scrollLeft = navElement.current.scrollLeft < maxScrollLeft ? navElement.current.scrollLeft - 1000 : maxScrollLeft;
    }
  };

  const slideRight = (): void => {
    if (navElement.current) {
      const maxScrollLeft = navElement.current.scrollWidth - navElement.current.clientWidth; // maximum scroll position
      navElement.current.scrollLeft = navElement.current.scrollLeft < maxScrollLeft ? navElement.current.scrollLeft + 1000 : maxScrollLeft;
    }
  };

  const openMessageDropdown = (): void => {
    dispatch(updateHeader('home'));
    dispatch(updateCategoryContainer(true));
  };

  return (
    <>
    {openSidebar && <HomeHeaderSideBar setOpenSidebar={setOpenSidebar} />}
    <Popover.Group as="header">
      <nav
        className="navbar peer-checked:navbar-active relative z-[120] w-full border-b bg-white shadow-2xl shadow-gray-600/5 backdrop-blur dark:shadow-none">
        {!logout && authUser && !authUser.emailVerified && (
          <Banner
            bgColor="alert-warning"
            showLink={true}
            linkText="Resend email"
            text="Please verify your email before you proceed."
            onClick={onResendEmail}
          />
        )}
        <div className="m-auto px-6 xl:container md:px-12 lg:px-6">
          <div className="flex flex-wrap items-center justify-between gap-6 md:gap-0 md:py-3 lg:py-5">
            <div className="flex w-full gap-x-4 lg:w-6/12">
              <div className="hidden w-full md:flex">
                <label htmlFor="hbr"
                  className="peer-checked:hamburger relative z-20 -ml-4 block cursor-pointer p-6 lg:hidden">
                  <Button
                    className="m-auto flex h-0.5 w-5 items-center rounded transition duration-300"
                    onClick={() => setOpenSidebar(!openSidebar)}
                    label={
                      <>{openSidebar ? <FaTimes className="h-6 w-6 text-sky-500" /> : <FaBars className="h-6 w-6 text-sky-500" />}</>
                    }
                  />
                </label>
                <div className="w-full gap-x-4 md:flex">
                  <Link
                    to="/"
                    onClick={() => {
                      dispatch(updateHeader('home'));
                      dispatch(updateCategoryContainer(true));
                    }}
                    className="relative z-10 flex cursor-pointer justify-center self-center text-2xl font-semibold text-black lg:text-3xl"
                  >
                    Jobber
                  </Link>
                  <HeaderSearchInput />
                </div>
                <div className="ml-2 flex items-center lg:hidden"><NotificationBell /></div>
              </div>
              <MobileHeaderSearchInput setOpenSidebar={setOpenSidebar} />
            </div>
            <div
              className="navmenu mb-16 hidden w-full cursor-pointer flex-wrap items-center justify-end space-y-8 rounded-3xl border border-gray-100 bg-white p-6 shadow-2xl shadow-gray-300/20 md:flex-nowrap lg:m-0 lg:flex lg:w-6/12 lg:space-y-0 lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
              <div className="text-[#74767e] lg:pr-4">
                <ul className="flex text-base font-medium">
                  <li className="flex items-center">
                    <NotificationBell />
                  </li>
                  <Popover as="li" className="relative z-50 flex cursor-pointer items-center">
                    {({ close }) => (
                      <>
                      <Popover.Button
                        aria-label="Inbox"
                        className="relative px-4"
                        onClick={openMessageDropdown}
                      >
                        <FaRegEnvelope />
                        {notification && notification.hasUnreadMessage && (
                          <span className="absolute -top-1 right-0 mr-2 inline-flex h-[6px] w-[6px] items-center justify-center rounded-full bg-[#ff62ab]"></span>
                        )}
                      </Popover.Button>
                      <Popover.Panel>
                        <div className="absolute right-0 mt-5 w-96">
                          <MessageDropdown setIsMessageDropdownOpen={() => close()} />
                        </div>
                      </Popover.Panel>
                      </>
                    )}
                  </Popover>
                  {ordersUrl && (
                    <li className="flex items-center">
                      <Link to={ordersUrl} className="px-3" onClick={() => {
                        if (hasSellerProfile) {
                          dispatch(updateHeader('sellerDashboard'));
                          dispatch(updateCategoryContainer(false));
                        }
                      }}>
                        Orders
                      </Link>
                    </li>
                  )}
                  {!hasSellerProfile && (
                    <li className="relative flex items-center">
                      <Link
                        to="/seller_onboarding"
                        className="relative ml-auto flex h-9 items-center justify-center rounded-full bg-sky-500 font-bold text-white hover:bg-sky-400 sm:px-6"
                      >
                        <span>Become a Seller</span>
                      </Link>
                    </li>
                  )}
                  {hasSellerProfile && sellerDashboardUrl && (
                    <li className="relative flex items-center">
                      <Link
                        to={sellerDashboardUrl}
                        onClick={() => {
                          dispatch(updateHeader('sellerDashboard'));
                          dispatch(updateCategoryContainer(false));
                        }}
                        className="relative ml-auto flex h-9 items-center justify-center rounded-full bg-sky-500 font-bold text-white hover:bg-sky-400 sm:px-6"
                      >
                        <span>Switch to Selling</span>
                      </Link>
                    </li>
                  )}
                  <Popover as="li" className="relative z-50 flex cursor-pointer items-center">
                    {({ close }) => (
                      <>
                        <Popover.Button className="relative flex gap-2 px-3 text-base font-medium">
                          <img src={authUser?.profilePicture} alt={`${authUser?.username ?? 'User'} profile`} className="h-7 w-7 rounded-full object-cover" />
                          <span className="flex self-center">{authUser.username}</span>
                        </Popover.Button>
                        <Popover.Panel>
                          <div className="absolute right-0 top-full z-50 mt-2 w-44">
                            <SettingsDropdown
                              seller={seller}
                              buyer={buyer}
                              authUser={authUser}
                              type="buyer"
                              setIsDropdownOpen={() => close()}
                            />
                          </div>
                        </Popover.Panel>
                      </>
                    )}
                  </Popover>
                </ul>
              </div>
            </div>
          </div>
        </div>

        {showCategoryContainer && (
          <div className="border-grey z-40 hidden w-full border border-x-0 border-b-0 sm:flex">
            <div className="justify-left md:justify-left container mx-auto flex px-6 lg:justify-center">
              <span onClick={slideLeft} className="flex w-auto cursor-pointer self-center pr-1 xl:hidden">
                <FaAngleLeft size={20} />
              </span>
              <div
                ref={navElement}
                className="relative inline-block h-full w-full items-center gap-6 overflow-x-auto scroll-smooth whitespace-nowrap py-2 text-sm font-medium lg:flex lg:justify-between"
              >
                {categories().map((category: string) => (
                  <span key={uuidv4()} className="mx-4 cursor-pointer first:ml-0 hover:text-sky-400 lg:mx-0">
                    <Link to={`/categories/${replaceSpacesWithDash(category)}`}>{category}</Link>
                  </span>
                ))}
              </div>
              <span onClick={slideRight} className="flex w-auto cursor-pointer self-center pl-1 xl:hidden">
                <FaAngleRight size={20} />
              </span>
            </div>
          </div>
        )}
      </nav>
    </Popover.Group>
    </>
  )
}

export default HomeHeader
