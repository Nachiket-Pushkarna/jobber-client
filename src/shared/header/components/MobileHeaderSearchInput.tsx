import { FC, ReactElement } from 'react';
import { FaBars } from 'react-icons/fa';
import { Link } from 'react-router-dom';
import { useAppDispatch } from 'src/store/store';
import { IHeaderSideBarProps } from '../interfaces/header.interface';
import Button from 'src/shared/button/button';
import { updateHeader } from '../reducers/header.reducer';
import { updateCategoryContainer } from '../reducers/category.reducer';
import HeaderSearchInput from './HeaderSearchInput';
import NotificationBell from './NotificationBell';


const MobileHeaderSearchInput: FC<IHeaderSideBarProps> = ({ setOpenSidebar }): ReactElement => {
  const dispatch = useAppDispatch();

  return (
    <div className="flex w-full flex-col gap-y-3 md:hidden">
      <div className="flex w-full gap-x-1">
        <label htmlFor="hbr" className="peer-checked:hamburger relatives z-20 -ml-4 cursor-pointer px-4 py-6">
          <Button
            type="button"
            className="m-auto flex h-0.5 w-5 items-center rounded transition duration-300"
            onClick={() => {
              if (setOpenSidebar) {
                setOpenSidebar(true);
              }
            }}
            label={<FaBars className="h-6 w-6 text-sky-500" />}
          />
        </label>
        <Link
          to="/"
          onClick={() => {
            dispatch(updateHeader('home'));
            dispatch(updateCategoryContainer(true));
          }}
          className="relative z-10 flex w-full cursor-pointer justify-center self-center text-2xl font-bold text-black lg:text-3xl"
        >
          Jobber
        </Link>
        <div className="flex w-12 shrink-0 items-center justify-end"><NotificationBell /></div>
      </div>
      <HeaderSearchInput />
    </div>
  );
};

export default MobileHeaderSearchInput;
