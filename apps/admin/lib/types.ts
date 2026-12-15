import type { Person, Tone } from '@qriodine/ui/portal';

export type SubscriptionStatus =
  | 'TRIAL'
  | 'ACTIVE'
  | 'PAST_DUE'
  | 'EXPIRED'
  | 'CANCELLED'
  | 'SUSPENDED';

export const STATUS: Record<SubscriptionStatus, { label: string; tone: Tone; isOpen: boolean }> = {
  TRIAL: { label: 'On trial', tone: 'teal', isOpen: true },
  ACTIVE: { label: 'Paying', tone: 'good', isOpen: true },
  PAST_DUE: { label: 'Payment late', tone: 'warn', isOpen: true },
  EXPIRED: { label: 'Expired', tone: 'bad', isOpen: false },
  SUSPENDED: { label: 'Suspended', tone: 'bad', isOpen: false },
  CANCELLED: { label: 'Cancelled', tone: 'bad', isOpen: false },
};

export interface Overview {
  restaurants: number;
  active: number;
  onTrial: number;
  paying: number;
  monthlyRevenue: string;
  ordersLast30Days: number;
  salesLast30Days: string;
  endingSoon: { id: string; name: string; status: SubscriptionStatus; endsAt: string }[];
}

export interface RestaurantRow {
  id: string;
  name: string;
  city: string | null;
  isActive: boolean;
  tables: number;
  dishes: number;
  orders: number;
  status: SubscriptionStatus | null;
  plan: string | null;
  endsAt: string | null;
}

export interface AccessKey {
  id: string;
  keyDisplay: string;
  type: 'TRIAL' | 'ACTIVATION' | 'DEMO';
  status: 'ACTIVE' | 'USED' | 'EXPIRED' | 'REVOKED';
  durationDays: number;
  maxDevices: number;
  notes: string | null;
  createdAt: string;
}

export interface Device {
  id: string;
  name: string;
  activatedAt: string;
  lastSeenAt: string;
}

export interface TableQr {
  tableId: string;
  tableName: string;
  isActive: boolean;
  qrEnabled: boolean;
  qr: { url: string } | null;
}

export interface RestaurantDetail {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  phone: string | null;
  email: string | null;
  isActive: boolean;
  createdAt: string;
  tables: number;
  dishes: number;
  orders: number;
  subscription: {
    status: SubscriptionStatus;
    planId: string;
    trialEndsAt: string | null;
    currentPeriodEnd: string | null;
    plan: { id: string; name: string };
  } | null;
  accessKeys: AccessKey[];
  /** Computers and phones unlocked with one of its keys. */
  licensedDevices: Device[];
  people: Person[];
}

export interface Plan {
  id: string;
  name: string;
  description: string | null;
  monthlyPrice: string;
  trialDays: number;
  maxTables: number;
  maxStaffAccounts: number;
  maxMenuItems: number;
  loyaltyEnabled: boolean;
  couponsEnabled: boolean;
  onlinePaymentEnabled: boolean;
  isActive: boolean;
  _count: { subscriptions: number };
}

export interface Activity {
  id: string;
  action: string;
  newValue: unknown;
  createdAt: string;
  restaurant: { id: string; name: string } | null;
  user: { email: string } | null;
}
