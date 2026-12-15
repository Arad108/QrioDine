import { OrderStatus } from '@prisma/client';

const { NEW, ACCEPTED, PREPARING, READY, SERVED, CANCELLED, REJECTED } = OrderStatus;

/** ORDER-SYSTEM.md §1.3 */
const TRANSITIONS: Partial<Record<OrderStatus, OrderStatus[]>> = {
  [NEW]: [ACCEPTED, REJECTED, CANCELLED],
  [ACCEPTED]: [PREPARING, CANCELLED],
  [PREPARING]: [READY, CANCELLED],
  [READY]: [SERVED],
};

export const OPEN_STATUSES: OrderStatus[] = [NEW, ACCEPTED, PREPARING, READY];
/** The food was never served, so nothing is owed. */
export const VOID_STATUSES: OrderStatus[] = [CANCELLED, REJECTED];

export const canMove = (from: OrderStatus, to: OrderStatus): boolean =>
  TRANSITIONS[from]?.includes(to) ?? false;

export const STATUS_TIMESTAMP: Partial<
  Record<OrderStatus, 'acceptedAt' | 'preparedAt' | 'readyAt' | 'servedAt' | 'cancelledAt'>
> = {
  [ACCEPTED]: 'acceptedAt',
  [PREPARING]: 'preparedAt',
  [READY]: 'readyAt',
  [SERVED]: 'servedAt',
  [CANCELLED]: 'cancelledAt',
  [REJECTED]: 'cancelledAt',
};
