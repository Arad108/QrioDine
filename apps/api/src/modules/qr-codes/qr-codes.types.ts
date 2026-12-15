export interface ResolvedQr {
  restaurantId: string;
  tableId: string;
  qrCodeId: string;
  currency: string;
  context: PublicQrContext;
}

/** What a guest's browser learns from a QR token. Deliberately carries no internal ids. */
export interface PublicQrContext {
  restaurant: {
    name: string;
    slug: string;
    description: string | null;
    logoUrl: string | null;
    primaryColor: string | null;
  };
  table: { name: string };
  ordering: {
    enabled: boolean;
    requirePhone: boolean;
    /** The restaurant runs a points scheme, so a phone number earns the guest something. */
    loyalty: boolean;
  };
}

export interface TableQr {
  tableId: string;
  tableName: string;
  capacity: number | null;
  isActive: boolean;
  /** Off: guests cannot use the code until somebody turns it on again. */
  qrEnabled: boolean;
  /** Null when the table has no live QR. */
  qr: { token: string; url: string; generatedAt: Date } | null;
}

export const QR_IMAGE_FORMATS = ['png', 'svg'] as const;
export type QrImageFormat = (typeof QR_IMAGE_FORMATS)[number];
