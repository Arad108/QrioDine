import { Prisma } from '@prisma/client';

export const ORDER_DETAILS = {
  table: { select: { id: true, name: true } },
  customer: { select: { id: true, name: true, phone: true } },
  placedBy: { select: { firstName: true, lastName: true, email: true } },
  orderItems: {
    orderBy: [{ createdAt: 'asc' as const }, { id: 'asc' as const }],
    include: { variants: true, addons: true },
  },
  payments: { orderBy: { createdAt: 'desc' as const }, take: 1 },
  feedback: { select: { rating: true, comment: true } },
} satisfies Prisma.OrderInclude;

export type OrderWithDetails = Prisma.OrderGetPayload<{ include: typeof ORDER_DETAILS }>;

/** What both the guest and the restaurant see of an order. Money is decimal text. */
export function toOrderSummary(order: OrderWithDetails) {
  const payment = order.payments[0];
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    tableName: order.table.name,
    note: order.specialInstructions,
    reason: order.cancelledReason ?? order.rejectedReason,
    placedAt: order.createdAt,
    acceptedAt: order.acceptedAt,
    readyAt: order.readyAt,
    servedAt: order.servedAt,
    subtotal: order.subtotalAmount.toFixed(2),
    discount: order.discountAmount
      .add(order.couponDiscountAmount)
      .add(order.loyaltyRedemptionAmount)
      .toFixed(2),
    couponCode: order.couponCode,
    tax: order.taxAmount.toFixed(2),
    total: order.totalAmount.toFixed(2),
    payment: payment ? { status: payment.status, method: payment.method } : null,
    items: order.orderItems.map((item) => ({
      id: item.id,
      name: item.itemName,
      quantity: item.quantity,
      choices: [
        ...item.variants.map(({ variantName }) => variantName),
        ...item.addons.map(({ addonName }) => addonName),
      ],
      note: item.specialInstructions,
      total: item.lineTotal.toFixed(2),
    })),
    feedback: order.feedback,
  };
}

/** Adds what only the restaurant may see. */
export function toRestaurantOrder(order: OrderWithDetails) {
  return {
    ...toOrderSummary(order),
    tableId: order.table.id,
    customer: order.customer,
    /** The member of staff who took the order, or null when the guest ordered. */
    takenBy: order.placedBy ? staffName(order.placedBy) : null,
    loyaltyPointsEarned: order.loyaltyPointsEarned,
    loyaltyPointsRedeemed: order.loyaltyPointsRedeemed,
  };
}

const staffName = ({ firstName, lastName, email }: NonNullable<OrderWithDetails['placedBy']>) =>
  [firstName, lastName].filter(Boolean).join(' ') || email;

export type RestaurantOrder = ReturnType<typeof toRestaurantOrder>;
