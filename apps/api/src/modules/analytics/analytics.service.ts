import { Injectable } from '@nestjs/common';
import { OrderStatus, PaymentMethod, PaymentStatus, Prisma } from '@prisma/client';
import { ErrorCode } from '../../common/constants/error-codes';
import { unprocessable } from '../../common/utils/errors.util';
import { assertTenantId } from '../../database/base.repository';
import { PrismaService } from '../../database/prisma.service';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_DAYS = 366;

export interface DayRow {
  day: string;
  orders: number;
  sales: string;
}

/** Sales count every order that was not cancelled or rejected, on the restaurant's own calendar. */
@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async report(restaurantId: string, from: string, to: string) {
    assertTenantId(restaurantId);
    const days = listDays(from, to);
    const { timezone, currency } = await this.prisma.restaurant.findUniqueOrThrow({
      where: { id: restaurantId },
      select: { timezone: true, currency: true },
    });
    const local = Prisma.sql`(o.created_at AT TIME ZONE ${timezone})`;
    const inPeriod = Prisma.sql`
      o.restaurant_id = ${restaurantId}::uuid
      AND ${local}::date BETWEEN ${from}::date AND ${to}::date`;
    const notVoid = Prisma.sql`
      o.status NOT IN (${OrderStatus.CANCELLED}::"OrderStatus", ${OrderStatus.REJECTED}::"OrderStatus")`;

    const [byDay, byHour, topItems, payments, [voided], [rating]] = await Promise.all([
      this.prisma.$queryRaw<DayRow[]>`
        SELECT to_char(${local}, 'YYYY-MM-DD') AS day, count(*)::int AS orders,
               sum(o.total_amount)::text AS sales
        FROM orders o WHERE ${inPeriod} AND ${notVoid} GROUP BY 1`,
      this.prisma.$queryRaw<{ hour: number; orders: number }[]>`
        SELECT extract(hour FROM ${local})::int AS hour, count(*)::int AS orders
        FROM orders o WHERE ${inPeriod} AND ${notVoid} GROUP BY 1 ORDER BY 1`,
      this.prisma.$queryRaw<{ name: string; quantity: number; sales: string }[]>`
        SELECT i.item_name AS name, sum(i.quantity)::int AS quantity, sum(i.line_total)::text AS sales
        FROM order_items i JOIN orders o ON o.id = i.order_id
        WHERE ${inPeriod} AND ${notVoid} GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 10`,
      this.prisma.$queryRaw<{ method: PaymentMethod; count: number; amount: string }[]>`
        SELECT p.method, count(*)::int AS count, sum(p.amount)::text AS amount
        FROM payments p JOIN orders o ON o.id = p.order_id
        WHERE ${inPeriod} AND p.status = ${PaymentStatus.SUCCESS}::"PaymentStatus"
        GROUP BY 1 ORDER BY sum(p.amount) DESC`,
      this.prisma.$queryRaw<{ count: number }[]>`
        SELECT count(*)::int AS count FROM orders o WHERE ${inPeriod} AND NOT (${notVoid})`,
      this.prisma.$queryRaw<{ average: number | null; count: number }[]>`
        SELECT avg(f.rating)::float AS average, count(*)::int AS count
        FROM feedback f JOIN orders o ON o.id = f.order_id WHERE ${inPeriod}`,
    ]);

    const found = new Map(byDay.map((row) => [row.day, row]));
    const orders = byDay.reduce((sum, row) => sum + row.orders, 0);
    const sum = (values: string[]) =>
      values.reduce((total, value) => total.add(value), new Prisma.Decimal(0));
    const sales = sum(byDay.map((row) => row.sales));
    return {
      currency,
      totals: {
        orders,
        sales: sales.toFixed(2),
        averageOrder: orders ? sales.div(orders).toFixed(2) : '0.00',
        collected: sum(payments.map(({ amount }) => amount)).toFixed(2),
        cancelled: voided?.count ?? 0,
        rating: rating?.average ?? null,
        ratings: rating?.count ?? 0,
      },
      days: days.map((day) => found.get(day) ?? { day, orders: 0, sales: '0.00' }),
      hours: byHour,
      topItems,
      payments,
    };
  }
}

/** Every date from `from` to `to`, so quiet days show as zero. */
function listDays(from: string, to: string): string[] {
  const start = Date.parse(`${from}T00:00:00Z`);
  const count = (Date.parse(`${to}T00:00:00Z`) - start) / DAY_MS + 1;
  if (!Number.isFinite(count) || count < 1 || count > MAX_DAYS) {
    throw unprocessable(ErrorCode.VALIDATION_ERROR, 'Choose a period of up to one year');
  }
  return Array.from({ length: count }, (_, index) =>
    new Date(start + index * DAY_MS).toISOString().slice(0, 10),
  );
}
