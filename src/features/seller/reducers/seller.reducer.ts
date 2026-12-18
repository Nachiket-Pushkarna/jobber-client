import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { ISellerDocument } from '@nachiket-pushkarna/jobber-shared';
import { emptySellerData } from 'src/shared/utils/static-data';

const initialValue: ISellerDocument = emptySellerData;

const sellerSlice = createSlice({
  name: 'seller',
  initialState: initialValue,
  reducers: {
    addSeller: (_state, action: PayloadAction<ISellerDocument>) => action.payload,
    emptySeller: (): ISellerDocument => {
      return emptySellerData;
    }
  }
});

export const { addSeller, emptySeller } = sellerSlice.actions;
export default sellerSlice.reducer;
