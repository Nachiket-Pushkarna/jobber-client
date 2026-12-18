import { describe, expect, it } from 'vitest';

import authReducer, { addAuthUser, clearAuthUser } from 'src/features/auth/reducers/auth.reducer';
import logoutReducer, { logout, updateLogout } from 'src/features/auth/reducers/logout.reducer';
import buyerReducer, { addBuyer, emptyBuyer } from 'src/features/buyer/reducer/buyer.reducer';
import sellerReducer, { addSeller, emptySeller } from 'src/features/seller/reducers/seller.reducer';
import categoryReducer, { updateCategoryContainer } from 'src/shared/header/reducers/category.reducer';
import headerReducer, { updateHeader } from 'src/shared/header/reducers/header.reducer';
import notificationReducer, { updateNotification } from 'src/shared/header/reducers/notification.reducer';
import { emptyBuyerData, emptySellerData, initialAuthUserValues } from 'src/shared/utils/static-data';
import { rootReducers } from 'src/store/store';

describe('frontend reducers', () => {
  const initialize = { type: 'test/initialize' };
  const user = { ...initialAuthUserValues, id: 1, username: 'Buyer' };

  it('adds an authenticated user and clears the old profile', () => {
    const loggedIn = authReducer(undefined, addAuthUser({ authInfo: user }));
    expect(loggedIn).toEqual(user);
    expect(authReducer(loggedIn, clearAuthUser(undefined))).toEqual(initialAuthUserValues);
  });

  it('stores buyer and seller profiles independently and resets them', () => {
    const buyer = { ...emptyBuyerData, username: 'Buyer' };
    const seller = { ...emptySellerData, username: 'Seller' };
    const buyerState = buyerReducer(undefined, addBuyer(buyer));
    const sellerState = sellerReducer(undefined, addSeller(seller));
    expect(buyerState).toEqual(buyer);
    expect(sellerState).toEqual(seller);
    expect(buyerReducer(buyerState, emptyBuyer())).toEqual(emptyBuyerData);
    expect(sellerReducer(sellerState, emptySeller())).toEqual(emptySellerData);
  });

  it('switches the navigation mode and hides the category strip', () => {
    expect(headerReducer(undefined, initialize)).toBe('index');
    expect(headerReducer('index', updateHeader('home'))).toBe('home');
    expect(categoryReducer(undefined, initialize)).toBe(true);
    expect(categoryReducer(true, updateCategoryContainer(false))).toBe(false);
  });

  it('updates an inbox notification without clearing an unread order notification', () => {
    const before = { hasUnreadMessage: false, hasUnreadNotification: true };
    expect(notificationReducer(before, updateNotification({ hasUnreadMessage: true }))).toEqual({
      hasUnreadMessage: true, hasUnreadNotification: true
    });
    expect(before.hasUnreadMessage).toBe(false);
  });

  it('updates the logged-out flag', () => {
    expect(logoutReducer(undefined, initialize)).toBe(true);
    expect(logoutReducer(true, updateLogout(false))).toBe(false);
  });

  it('resets protected data and unread flags on logout', () => {
    let current = rootReducers(undefined, addAuthUser({ authInfo: user }));
    current = rootReducers(current, addBuyer({ ...emptyBuyerData, username: 'Buyer' }));
    current = rootReducers(current, updateNotification({ hasUnreadMessage: true }));
    expect(rootReducers(current, logout(undefined))).toEqual(rootReducers(undefined, initialize));
  });
});
