'use client';

import { useEffect, useState } from 'react';
import { Button } from '@qriodine/ui';
import {
  Badge,
  Form,
  formatDateTime,
  formatMoney,
  Modal,
  SelectField,
  TextareaField,
  Tone,
  useAction,
  useFeedback,
  useLoad,
  useSession,
} from '@qriodine/ui/portal';
import { useLiveOrders } from '@/lib/live-orders';
import { Loyalty, ME, Order, OrderStatus } from '@/lib/types';
import { useRestaurant } from './RestaurantApp';

export const STATUS: Record<OrderStatus, { label: string; tone: Tone }> = {
  NEW: { label: 'New', tone: 'warn' },
  ACCEPTED: { label: 'Accepted', tone: 'teal' },
  PREPARING: { label: 'Cooking', tone: 'teal' },
  READY: { label: 'Ready', tone: 'good' },
  SERVED: { label: 'Served', tone: 'neutral' },
  CANCELLED: { label: 'Cancelled', tone: 'bad' },
  REJECTED: { label: 'Rejected', tone: 'bad' },
};

/** The one step that comes next, and what its button says. */
export const NEXT: Partial<Record<OrderStatus, { status: OrderStatus; label: string }>> = {
  NEW: { status: 'ACCEPTED', label: 'Accept' },
  ACCEPTED: { status: 'PREPARING', label: 'Start cooking' },
  PREPARING: { status: 'READY', label: 'Mark ready' },
  READY: { status: 'SERVED', label: 'Mark served' },
};

const isVoid = ({ status }: Order) => status === 'CANCELLED' || status === 'REJECTED';

export function PaymentBadge({ order }: { order: Order }) {
  const { payment } = order;
  if (!payment || payment.status === 'NOT_REQUIRED') return null;
  if (payment.status === 'SUCCESS') {
    return <Badge tone="good">Paid · {payment.method === 'razorpay' ? 'online' : payment.method}</Badge>;
  }
  if (payment.status === 'REFUNDED') return <Badge tone="neutral">Refunded</Badge>;
  return <Badge tone="warn">Not paid</Badge>;
}

/** Re-renders every half minute, so waiting times stay right. */
export function useMinutesSince(): (time: string) => number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return (time) => Math.max(0, Math.floor((now - Date.parse(time)) / 60_000));
}

export function Waiting({ minutes, isLate }: { minutes: number; isLate: boolean }) {
  const hours = Math.round(minutes / 60);
  const text =
    minutes < 1
      ? 'Just now'
      : minutes < 90
        ? `${minutes} min`
        : hours < 48
          ? `${hours} h`
          : `${Math.round(hours / 24)} days`;
  return isLate ? (
    <Badge tone="bad">{text}, late</Badge>
  ) : (
    <span className="whitespace-nowrap text-sm text-[var(--color-soft-gray)]">{text}</span>
  );
}

export function OrderLines({ order, large }: { order: Order; large?: boolean }) {
  return (
    <ul className={large ? 'space-y-3 text-lg' : 'space-y-1.5 text-sm'}>
      {order.items.map((item) => (
        <li key={item.id} className="flex gap-3">
          <span className="min-w-[1.75rem] font-semibold text-[var(--color-aqua-teal)]">
            {item.quantity}×
          </span>
          <span className="min-w-0 break-words">
            {item.name}
            {item.choices.length > 0 && (
              <span className="block text-[0.9em] text-[var(--color-soft-gray)]">
                {item.choices.join(', ')}
              </span>
            )}
            {item.note && (
              <span className="block text-[0.9em] text-[var(--color-champagne)]">“{item.note}”</span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function OrderNote({ order }: { order: Order }) {
  if (!order.note) return null;
  return (
    <p className="mt-3 break-words rounded-lg bg-[#E7C873]/10 px-3 py-2 text-sm text-[var(--color-champagne)]">
      {order.note}
    </p>
  );
}

export function useOrderActions(onChange?: (order: Order) => void) {
  const { api } = useSession();
  const { reload } = useLiveOrders();
  const { run, busy } = useAction();
  const act = (call: () => Promise<Order>, done?: string) =>
    run(async () => {
      try {
        const changed = await call();
        onChange?.(changed);
      } finally {
        await reload(); // also after a failure: somebody else may have changed the order first
      }
    }, done);
  const url = (order: Order) => `${ME}/orders/${order.id}`;
  return {
    busy,
    move: (order: Order, status: OrderStatus, reason?: string) =>
      act(() => api.patch<Order>(`${url(order)}/status`, { status, reason })),
    pay: (order: Order, method: string) =>
      act(() => api.post<Order>(`${url(order)}/payment`, { method }), 'Payment saved'),
    checkPayment: (order: Order) => act(() => api.post<Order>(`${url(order)}/check-payment`)),
    refund: (order: Order) => act(() => api.post<Order>(`${url(order)}/refund`), 'Refunded'),
    useReward: (order: Order, rewardId: string) =>
      act(() => api.post<Order>(`${url(order)}/reward`, { rewardId }), 'Reward used'),
  };
}

/** Everything about one order, with payment, reward, cancel and refund. */
export function OrderDialog({
  order: given,
  onClose,
  onChange,
}: {
  order: Order;
  onClose: () => void;
  onChange?: () => void;
}) {
  const { isOwner } = useSession();
  const { restaurant } = useRestaurant();
  const { confirm } = useFeedback();
  const { orders } = useLiveOrders();
  const [changed, setChanged] = useState<Order | null>(null);
  // The live list is newest when it has this order; otherwise the last answer to an action is.
  const order = orders?.find(({ id }) => id === given.id) ?? changed ?? given;
  const actions = useOrderActions((next) => {
    setChanged(next);
    onChange?.();
  });
  const [stopping, setStopping] = useState(false);

  const money = (amount: string) => formatMoney(amount, restaurant.currency);
  const next = NEXT[order.status];
  const payment = order.payment?.status;
  const isUnpaid = payment === 'PAY_AT_RESTAURANT' || payment === 'PENDING' || payment === 'FAILED';
  const canStop =
    isUnpaid && (order.status === 'NEW' || (isOwner && ['ACCEPTED', 'PREPARING'].includes(order.status)));

  if (stopping) {
    return (
      <StopDialog
        order={order}
        onClose={() => setStopping(false)}
        onStop={async (reason) => {
          const status = order.status === 'NEW' ? 'REJECTED' : 'CANCELLED';
          if (await actions.move(order, status, reason)) setStopping(false);
        }}
      />
    );
  }

  return (
    <Modal title={`${order.tableName} · ${order.orderNumber}`} onClose={onClose}>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Badge tone={STATUS[order.status].tone}>{STATUS[order.status].label}</Badge>
        <PaymentBadge order={order} />
        <span className="text-sm text-[var(--color-soft-gray)]">{formatDateTime(order.placedAt)}</span>
      </div>
      {order.reason && <p className="mb-4 text-sm">Reason: {order.reason}</p>}
      <OrderLines order={order} />
      <OrderNote order={order} />
      {order.takenBy && (
        <p className="mt-4 text-sm text-[var(--color-soft-gray)]">Taken by {order.takenBy}</p>
      )}
      {order.customer && (
        <p className="mt-4 text-sm text-[var(--color-soft-gray)]">
          Guest: {order.customer.name ?? 'No name'},{' '}
          <a href={`tel:${order.customer.phone}`} className="text-[var(--color-aqua-teal)]">
            {order.customer.phone}
          </a>
        </p>
      )}

      <dl className="mt-5 space-y-1 border-t border-white/10 pt-4 text-sm">
        <Amount label="Dishes" value={money(order.subtotal)} />
        {Number(order.discount) > 0 && (
          <Amount
            label={order.couponCode ? `Discount (${order.couponCode})` : 'Discount'}
            value={`−${money(order.discount)}`}
          />
        )}
        {Number(order.tax) > 0 && <Amount label="GST" value={money(order.tax)} />}
        <div className="flex justify-between pt-1 text-lg font-semibold">
          <dt>Total</dt>
          <dd>{money(order.total)}</dd>
        </div>
      </dl>
      {order.feedback && (
        <p className="mt-4 text-sm">
          Guest rated {order.feedback.rating} of 5{order.feedback.comment && `: “${order.feedback.comment}”`}
        </p>
      )}

      {isUnpaid && !isVoid(order) && (
        <div className="mt-5">
          <p className="mb-2 text-sm font-medium">Guest paid by</p>
          <div className="flex flex-wrap gap-2">
            {[
              ['cash', 'Cash'],
              ['upi', 'UPI'],
              ['counter', 'Card or other'],
            ].map(([method, label]) => (
              <Button
                key={method}
                size="sm"
                variant="secondary"
                disabled={actions.busy}
                onClick={() => void actions.pay(order, method!)}
              >
                {label}
              </Button>
            ))}
            {payment !== 'PAY_AT_RESTAURANT' && (
              <Button
                size="sm"
                variant="outline"
                disabled={actions.busy}
                onClick={() => void actions.checkPayment(order)}
              >
                Check online payment
              </Button>
            )}
          </div>
        </div>
      )}
      {payment === 'PAY_AT_RESTAURANT' &&
        !isVoid(order) &&
        order.customer &&
        order.loyaltyPointsRedeemed === 0 && (
          <RewardPicker busy={actions.busy} onUse={(id) => void actions.useReward(order, id)} />
        )}

      <div className="mt-6 flex flex-wrap gap-3">
        {next && (
          <Button disabled={actions.busy} onClick={() => void actions.move(order, next.status)}>
            {next.label}
          </Button>
        )}
        {canStop && (
          <Button variant="ghost" disabled={actions.busy} onClick={() => setStopping(true)}>
            {order.status === 'NEW' ? 'Reject order' : 'Cancel order'}
          </Button>
        )}
        {isOwner && payment === 'SUCCESS' && (
          <Button
            variant="ghost"
            disabled={actions.busy}
            onClick={async () => {
              const online = order.payment?.method === 'razorpay';
              const isSure = await confirm({
                title: `Refund ${money(order.total)}?`,
                text: online
                  ? 'Razorpay sends the full amount back to the guest. This cannot be undone.'
                  : 'This records the refund. Please hand the money back to the guest yourself.',
                action: 'Refund',
              });
              if (isSure) void actions.refund(order);
            }}
          >
            Refund
          </Button>
        )}
      </div>
    </Modal>
  );
}

export const Amount = ({ label, value }: { label: string; value: string }) => (
  <div className="flex justify-between text-[var(--color-soft-gray)]">
    <dt>{label}</dt>
    <dd>{value}</dd>
  </div>
);

function RewardPicker({ busy, onUse }: { busy: boolean; onUse: (rewardId: string) => void }) {
  const { data } = useLoad<Loyalty>(`${ME}/loyalty`);
  const rewards = data?.rewards.filter(({ isActive }) => isActive) ?? [];
  const [chosen, setChosen] = useState('');
  if (!data?.config?.isEnabled || rewards.length === 0) return null;
  return (
    <div className="mt-5 flex items-end gap-3">
      <SelectField
        label="Use a reward for this guest"
        value={chosen}
        onChange={(event) => setChosen(event.target.value)}
        options={[
          { value: '', label: 'Choose a reward' },
          ...rewards.map(({ id, name, pointsRequired }) => ({
            value: id,
            label: `${name} (${pointsRequired} points)`,
          })),
        ]}
      />
      <Button variant="secondary" disabled={!chosen || busy} onClick={() => onUse(chosen)}>
        Use
      </Button>
    </div>
  );
}

function StopDialog({
  order,
  onStop,
  onClose,
}: {
  order: Order;
  onStop: (reason: string) => Promise<void>;
  onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  const word = order.status === 'NEW' ? 'Reject' : 'Cancel';
  return (
    <Modal title={`${word} ${order.orderNumber}?`} onClose={onClose}>
      <Form submitLabel={`${word} order`} onSubmit={() => onStop(reason)}>
        <TextareaField
          label="Reason (the guest will see this)"
          required
          maxLength={300}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </Form>
    </Modal>
  );
}
