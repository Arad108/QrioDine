import type { CartDish } from '@qriodine/utils';

export type OrderStatus =
  | 'NEW'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'READY'
  | 'SERVED'
  | 'CANCELLED'
  | 'REJECTED';

export type PaymentStatus =
  | 'PENDING'
  | 'SUCCESS'
  | 'FAILED'
  | 'REFUNDED'
  | 'NOT_REQUIRED'
  | 'PAY_AT_RESTAURANT';

export interface Order {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  tableId: string;
  tableName: string;
  note: string | null;
  reason: string | null;
  placedAt: string;
  subtotal: string;
  discount: string;
  couponCode: string | null;
  tax: string;
  total: string;
  payment: { status: PaymentStatus; method: string } | null;
  items: {
    id: string;
    name: string;
    quantity: number;
    choices: string[];
    note: string | null;
    total: string;
  }[];
  feedback: { rating: number; comment: string | null } | null;
  customer: { id: string; name: string | null; phone: string } | null;
  /** The member of staff who took the order, or null when the guest ordered. */
  takenBy: string | null;
  loyaltyPointsEarned: number;
  loyaltyPointsRedeemed: number;
}

export interface Plan {
  name: string;
  maxTables: number;
  maxStaffAccounts: number;
  maxMenuItems: number;
  loyaltyEnabled: boolean;
  couponsEnabled: boolean;
  onlinePaymentEnabled: boolean;
}

export interface Settings {
  allowGuestOrdering: boolean;
  requirePhoneForOrder: boolean;
  autoAcceptOrders: boolean;
  showItemImages: boolean;
  showUnavailableItems: boolean;
  orderPreparationTimeMinutes: number;
  gstEnabled: boolean;
  gstPercentage: string;
  razorpayKeyId: string | null;
  hasRazorpaySecret: boolean;
}

export interface Restaurant {
  id: string;
  name: string;
  description: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  gstNumber: string | null;
  logoUrl: string | null;
  currency: string;
  timezone: string;
  settings: Settings | null;
  subscription: {
    status: string;
    trialEndsAt: string | null;
    currentPeriodEnd: string | null;
    plan: Plan;
  } | null;
}

export interface TableRow {
  tableId: string;
  tableName: string;
  capacity: number | null;
  isActive: boolean;
  qrEnabled: boolean;
  qr: { token: string; url: string; generatedAt: string } | null;
}

export interface OptionGroup {
  id?: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  options: { id?: string; name: string; price: string }[];
}

export type DietaryType = 'veg' | 'non_veg' | 'vegan' | 'egg';

export interface Dish {
  id: string;
  categoryId: string;
  name: string;
  description: string | null;
  price: string;
  imageUrl: string | null;
  dietaryType: DietaryType | null;
  isAvailable: boolean;
  isSpecial: boolean;
  isActive: boolean;
  featuredWeight: number;
  variantGroups: OptionGroup[];
  addonGroups: OptionGroup[];
}

export interface Category {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  items: Dish[];
}

export interface Menu {
  currency: string;
  categories: Category[];
}

/** A dish as the API sends it, where every choice has its id. */
export type OrderDish = Dish & CartDish;
export interface OrderMenu {
  currency: string;
  categories: (Omit<Category, 'items'> & { items: OrderDish[] })[];
}

export interface Quote {
  subtotal: string;
  discount: { name: string; code: string | null; amount: string } | null;
  tax: string;
  total: string;
}

export interface Offer {
  id: string;
  name: string;
  type: 'percentage' | 'flat';
  value: string;
  code: string | null;
  minOrderAmount: string;
  maxDiscountAmount: string | null;
  applicableTo: 'all' | 'category' | 'item';
  categoryIds: string[];
  itemIds: string[];
  customerEligibility: 'all' | 'first_order';
  startAt: string | null;
  endAt: string | null;
  daysOfWeek: number[];
  timeStart: string | null;
  timeEnd: string | null;
  usageLimit: number | null;
  usageCount: number;
  perCustomerLimit: number;
  isActive: boolean;
}

export interface Reward {
  id: string;
  name: string;
  pointsRequired: number;
  rewardType: 'flat_discount' | 'percentage_discount' | 'free_item';
  rewardValue: string;
  freeItemId: string | null;
  freeItem: { name: string } | null;
  isActive: boolean;
}

export interface Loyalty {
  config: {
    isEnabled: boolean;
    earnPointsPerAmount: string;
    earnAmountDivisor: string;
    minOrderAmountToEarn: string;
  } | null;
  rewards: Reward[];
}

/** Every restaurant route starts with this; the API works out which restaurant it is. */
export const ME = '/restaurants/me';
