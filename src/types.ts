export type OrderStatus = 'pending' | 'cooking' | 'ready' | 'completed' | 'cancelled';

export type PaymentStatus = 'unpaid' | 'pending_payment' | 'paid' | 'failed';

export interface MenuItem {
  id: string;
  name: string;
  price: number;
  description: string;
  image: string;
  category: string;
  stallName: string;
  prepTime: number; // in minutes
  rating: number;
  available: boolean;
  stock?: number;      // Real-time stock count
  maxStock?: number;   // Full capacity stock level
  customization?: {
    title: string;
    required: boolean;
    options: { name: string; price: number }[];
  }[];
}

export interface VoteOption {
  id: string;
  name: string;
  stallName: string;
  price: number;
  image: string;
  votes: number;
  preOrdersCount: number;
  votedUsers: string[]; // Computed client-side from user's vote receipts
  isAiSuggested?: boolean;
  reason?: string;
}

export interface SelectedOption {
  categoryTitle: string;
  name: string;
  price: number;
}

export interface CartItem {
  id: string; // Unique id for cart item (menuItemId + customized options key)
  menuItem: MenuItem;
  quantity: number;
  notes: string;
  translatedNote?: string;
  noteLanguage?: string;
  noteAllergenAlert?: string;
  selectedOptions: SelectedOption[];
}

export interface Order {
  id: string;
  userId?: string;
  queueNumber: string;
  items: CartItem[];
  totalAmount: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  createdAt: string;
  paymentTime?: string;
  estimatedCompletionTime?: string;
  note?: string;
  stallName: string;
  deliveryType?: 'pickup' | 'delivery';
  deliveryLocation?: string;
  deliveryFee?: number;
  isSimulated?: boolean;
}

export interface FoodStall {
  id: string;
  name: string;
  description: string;
  image: string;
  rating: number;
  popularMenu: string;
  isPopular?: boolean;
}

export interface Notification {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  type: 'info' | 'success' | 'warning' | 'promo';
  read: boolean;
  orderId?: string;
  promoId?: string;
}

export interface Promotion {
  id: string;
  title: string;
  description: string;
  stallName: string;
  type: 'discount' | 'special_menu' | 'limited_offer' | 'coupon';
  value?: number; // Discount value (THB or percentage)
  originalPrice?: number;
  promoPrice?: number;
  menuItemId?: string; // Linked menu item
  imageUrl: string;
  code?: string;
  tag?: string; // e.g., 'FLASH DEAL', 'เมนูวันนี้', 'ลด 15%'
  claimedBy?: string[]; // Legacy/UI field; persisted via user.claimedPromoIds
  expiryTime?: string; // For countdown timers!
}

export interface Coupon {
  id: string;
  code: string;
  value: number;
  costPoints: number;
  redeemedAt: string;
  used: boolean;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: 'student' | 'personnel' | 'guest';
  studentId?: string;
  balance: number;
  points: number;
  avatar: string;
  coupons?: Coupon[];
  claimedPromoIds?: string[];
  dailyPointsClaimedDate?: string;
}

