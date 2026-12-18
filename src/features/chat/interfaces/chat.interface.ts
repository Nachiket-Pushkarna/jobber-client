import {
  IMessageDocument as ISharedMessageDocument,
  ISellerDocument,
  ISellerGig,
} from '@nachiket-pushkarna/jobber-shared';
import { ChangeEvent, Dispatch, FormEvent, SetStateAction } from 'react';


export interface IChatWindowProps {
  chatMessages: IMessageDocument[];
  setChatMessages: Dispatch<SetStateAction<IMessageDocument[]>>;
}

export interface IFilePreviewProps {
  image: string;
  file: File;
  isLoading: boolean;
  message: string;
  handleChange: (event: ChangeEvent) => void;
  onSubmit: (event: FormEvent) => void;
  onRemoveImage: () => void;
}

export interface IConversationDocument {
  _id: string;
  conversationId: string;
  senderUsername: string;
  receiverUsername: string;
}

export type IMessageDocument = ISharedMessageDocument;

export interface IChatBoxProps {
  seller: IChatSellerProps;
  buyer: IChatBuyerProps;
  gigId: string;
  onClose: () => void;
}

export interface IChatSellerProps {
  _id: string;
  username: string;
  profilePicture: string;
  responseTime: number;
}

export interface IChatBuyerProps {
  _id: string;
  username: string;
  profilePicture: string;
}

export interface IChatMessageProps {
  message: IMessageDocument;
  seller?: ISellerDocument;
  gig?: ISellerGig;
}
