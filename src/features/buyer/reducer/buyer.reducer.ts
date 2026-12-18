import { IBuyerDocument } from '@nachiket-pushkarna/jobber-shared';
import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { emptyBuyerData } from 'src/shared/utils/static-data';

const initialValue: IBuyerDocument = emptyBuyerData;

const buyerSlice = createSlice({
  name: 'buyer',
  initialState: initialValue,
  reducers: {
    addBuyer: (_state, action: PayloadAction<IBuyerDocument>): IBuyerDocument => {
      return action.payload;
    },
    emptyBuyer: (): IBuyerDocument => {
      return emptyBuyerData;
    }
  }
});

export const { addBuyer, emptyBuyer } = buyerSlice.actions;
export default buyerSlice.reducer;
