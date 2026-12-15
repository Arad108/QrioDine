import { SubscriptionStatus } from '@prisma/client';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Nobody should lose their kitchen screen in the middle of dinner over a late payment. */
export const GRACE_DAYS = 3;

/** The columns {@link licenceState} needs. */
export const LICENCE_COLUMNS = { status: true, trialEndsAt: true, currentPeriodEnd: true } as const;

interface Term {
  status: SubscriptionStatus;
  trialEndsAt: Date | null;
  currentPeriodEnd: Date | null;
}

/** When the current trial or paid period runs out, if it has an end. */
export function endOfTerm(subscription: Term): Date | null {
  if (subscription.status === SubscriptionStatus.TRIAL) return subscription.trialEndsAt;
  if (subscription.status === SubscriptionStatus.ACTIVE) return subscription.currentPeriodEnd;
  return null;
}

/** `ended` can be put right with a new licence key; `suspended` only by the platform. */
export type LicenceState = 'ok' | 'ended' | 'suspended';

export function licenceState(
  restaurant: { isActive: boolean; deletedAt: Date | null },
  subscription: Term | undefined | null,
  now = new Date(),
): LicenceState {
  if (!restaurant.isActive || restaurant.deletedAt) return 'suspended';
  if (!subscription) return 'ok';
  const { status } = subscription;
  if (status === SubscriptionStatus.SUSPENDED) return 'suspended';
  if (status === SubscriptionStatus.EXPIRED || status === SubscriptionStatus.CANCELLED) return 'ended';
  const end = endOfTerm(subscription);
  return end && end.getTime() + GRACE_DAYS * DAY_MS <= now.getTime() ? 'ended' : 'ok';
}
