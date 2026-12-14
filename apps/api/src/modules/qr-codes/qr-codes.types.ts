export interface ResolvedQr {
  restaurantId: string;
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
}

export interface TableQr {
  tableId: string;
  tableName: string;
  /** Null when the table has no live QR. */
  qr: { token: string; url: string; generatedAt: Date } | null;
}

export const QR_IMAGE_FORMATS = ['png', 'svg'] as const;
export type QrImageFormat = (typeof QR_IMAGE_FORMATS)[number];
