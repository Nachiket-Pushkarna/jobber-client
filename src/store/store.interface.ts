import { IAuthUser, IBuyerDocument, ISellerDocument } from "@nachiket-pushkarna/jobber-shared";
import { INotification } from "src/shared/header/interfaces/header.interface";


export interface IReduxState {
  authUser: IAuthUser;
  header: string;
  logout: boolean;
  buyer: IBuyerDocument;
  seller: ISellerDocument;
  showCategoryContainer: boolean;
  notification: INotification;
}
