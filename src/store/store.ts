import { combineReducers, configureStore, Reducer } from '@reduxjs/toolkit';
import { FLUSH, PAUSE, PERSIST, persistReducer, PURGE, REGISTER, REHYDRATE } from 'redux-persist';
import storage from 'redux-persist/es/storage';
import { api } from './api';
import authReducer from 'src/features/auth/reducers/auth.reducer';
import { TypedUseSelectorHook, useDispatch, useSelector } from 'react-redux';
import logoutReducer from 'src/features/auth/reducers/logout.reducer';
import headerReducer from 'src/shared/header/reducers/header.reducer';
import categoryReducer from 'src/shared/header/reducers/category.reducer';
import buyerReducer from 'src/features/buyer/reducer/buyer.reducer';
import sellerReducer from 'src/features/seller/reducers/seller.reducer';
import notificationReducer from 'src/shared/header/reducers/notification.reducer';


const persistConfig = {
  key: 'root',
  storage: storage,
  blacklist: ['clientApi', '_persist']
}

export const combineReducer = combineReducers({
  [api.reducerPath]: api.reducer,
  authUser: authReducer,
  logout: logoutReducer,
  header: headerReducer,
  buyer: buyerReducer,
  showCategoryContainer: categoryReducer,
  seller: sellerReducer,
  notification: notificationReducer
});

export type RootState = ReturnType<typeof combineReducer>;

export const rootReducers: Reducer<RootState> = (state, action) => {
  // this is to reset the state to default when user logs out
  if (action.type === 'logout/logout') {
    state = {} as RootState;
  }
  return combineReducer(state, action);
};

const persistedReducer = persistReducer(persistConfig, rootReducers);

export const store = configureStore({
  devTools: true,
  reducer: persistedReducer,
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: [FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER]
      }
    }).concat(api.middleware)
});

export type AppDispatch = typeof store.dispatch;

export const useAppDispatch: () => AppDispatch = useDispatch;
export const useAppSelector: TypedUseSelectorHook<RootState> = useSelector;







