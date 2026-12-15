import { Prisma } from '@prisma/client';

export type Money = Prisma.Decimal;
export const ZERO = new Prisma.Decimal(0);

export const money = (value: Prisma.Decimal.Value): Money =>
  new Prisma.Decimal(value).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

export const percentOf = (amount: Money, percent: Prisma.Decimal.Value): Money =>
  money(amount.mul(percent).div(100));

export const minMoney = (a: Money, b: Money): Money => (a.lessThan(b) ? a : b);
