'use client';

import { useState } from 'react';
import { ApiError, type GuestOrder, sendFeedback } from '@/lib/api';
import { formatPrice } from '@qriodine/utils';
import { payOnline } from '@/lib/razorpay';
import { BottomSheet, FIELD, PRIMARY, Problem } from './BottomSheet';
import { Row } from './CheckoutSheet';

const STEPS = [
  { status: 'NEW', label: 'Sent to the restaurant' },
  { status: 'ACCEPTED', label: 'Accepted' },
  { status: 'PREPARING', label: 'Being cooked' },
  { status: 'READY', label: 'Ready, on its way to you' },
  { status: 'SERVED', label: 'Served' },
];

export const isStopped = ({ status }: GuestOrder) => status === 'CANCELLED' || status === 'REJECTED';

/** The order's progress in a few words, for the bar on the menu. */
export function progressText(order: GuestOrder): string {
  if (order.status === 'REJECTED') return 'Not accepted';
  if (order.status === 'CANCELLED') return 'Cancelled';
  return STEPS.find(({ status }) => status === order.status)?.label ?? '';
}

const messageOf = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';

/** Follows one order from the kitchen to the bill. */
export function OrderSheet({
  order,
  restaurantName,
  onChanged,
  onClose,
}: {
  order: GuestOrder;
  restaurantName: string;
  onChanged: () => Promise<void>;
  onClose: () => void;
}) {
  const [problem, setProblem] = useState<string | null>(null);
  const [isPaying, setIsPaying] = useState(false);
  const price = (amount: string) => formatPrice(amount, order.currency);
  const reached = STEPS.findIndex(({ status }) => status === order.status);
  const isPaid = order.payment?.status === 'SUCCESS';

  async function pay() {
    setIsPaying(true);
    setProblem(null);
    try {
      await payOnline(order.id, restaurantName);
    } catch (error) {
      setProblem(messageOf(error));
    } finally {
      await onChanged();
      setIsPaying(false);
    }
  }

  return (
    <BottomSheet
      title={order.orderNumber}
      onClose={onClose}
      footer={
        order.canPayOnline && (
          <button type="button" className={PRIMARY} disabled={isPaying} onClick={() => void pay()}>
            {isPaying ? 'Opening payment…' : `Pay online · ${price(order.total)}`}
          </button>
        )
      }
    >
      <div className="space-y-6">
        {problem && <Problem>{problem}</Problem>}
        {isStopped(order) ? (
          <Problem>
            {order.status === 'REJECTED'
              ? 'The restaurant could not take this order.'
              : 'This order was cancelled.'}{' '}
            {order.reason}
          </Problem>
        ) : (
          <>
            <ol aria-label="Progress" className="space-y-3">
              {STEPS.map(({ status, label }, index) => (
                <li
                  key={status}
                  aria-current={index === reached ? 'step' : undefined}
                  className={`flex items-center gap-3 ${
                    index === reached
                      ? 'font-semibold'
                      : index < reached
                        ? 'text-[var(--color-soft-gray)]'
                        : 'text-[var(--color-medium-gray)]'
                  }`}
                >
                  <span
                    aria-hidden
                    className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs ${
                      index <= reached
                        ? 'bg-[var(--color-qrio-teal)] text-[var(--color-midnight-navy)]'
                        : 'border border-white/20'
                    }`}
                  >
                    {index <= reached && '✓'}
                  </span>
                  {label}
                </li>
              ))}
            </ol>
            {order.preparationMinutes && reached < 3 && (
              <p className="text-sm text-[var(--color-soft-gray)]">
                Usually ready in about {order.preparationMinutes} minutes.
              </p>
            )}
          </>
        )}

        {order.status === 'SERVED' && <Feedback order={order} onSent={onChanged} />}

        <div className="border-t border-white/10 pt-5">
          <ul className="space-y-2 text-sm">
            {order.items.map((item) => (
              <li key={item.id} className="flex justify-between gap-4">
                <span>
                  {item.quantity} × {item.name}
                  {item.choices.length > 0 && (
                    <span className="block text-[var(--color-soft-gray)]">{item.choices.join(', ')}</span>
                  )}
                </span>
                <span>{price(item.total)}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-4 space-y-1.5 text-sm text-[var(--color-soft-gray)]">
            {Number(order.discount) > 0 && <Row label="Discount" value={`−${price(order.discount)}`} />}
            {Number(order.tax) > 0 && <Row label="GST" value={price(order.tax)} />}
            <div className="flex justify-between text-lg font-semibold text-[var(--color-white)]">
              <dt>Total</dt>
              <dd>{price(order.total)}</dd>
            </div>
          </dl>
          {!isStopped(order) && (
            <p className="mt-3 text-sm">
              {isPaid
                ? 'Paid. Thank you.'
                : order.payment?.status === 'REFUNDED'
                  ? 'Your money was refunded.'
                  : order.canPayOnline
                    ? 'Pay online here, or pay at the restaurant.'
                    : 'Please pay at the restaurant.'}
            </p>
          )}
        </div>
      </div>
    </BottomSheet>
  );
}

function Feedback({ order, onSent }: { order: GuestOrder; onSent: () => Promise<void> }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);

  if (order.feedback) {
    return <p className="rounded-xl bg-[var(--color-deep-navy)] p-4">Thank you for your feedback.</p>;
  }
  return (
    <form
      className="space-y-3 rounded-2xl bg-[var(--color-deep-navy)] p-4"
      onSubmit={(event) => {
        event.preventDefault();
        setIsSending(true);
        sendFeedback(order.id, { rating, comment })
          .then(onSent)
          .catch((error: unknown) => setProblem(messageOf(error)))
          .finally(() => setIsSending(false));
      }}
    >
      <fieldset>
        <legend className="font-medium">How was your food?</legend>
        <div className="mt-2 flex gap-1">
          {[1, 2, 3, 4, 5].map((stars) => (
            <button
              key={stars}
              type="button"
              aria-label={`${stars} of 5`}
              aria-pressed={rating === stars}
              onClick={() => setRating(stars)}
              className={`h-12 w-12 text-3xl ${stars <= rating ? 'text-[var(--color-warm-gold)]' : 'text-white/25'}`}
            >
              ★
            </button>
          ))}
        </div>
      </fieldset>
      {rating > 0 && (
        <>
          <textarea
            rows={2}
            maxLength={1000}
            aria-label="Comment"
            placeholder="Anything to add? (optional)"
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            className={`${FIELD} !h-auto !bg-[var(--color-midnight-navy)] py-3`}
          />
          <button type="submit" disabled={isSending} className={`${PRIMARY} !h-12`}>
            {isSending ? 'Sending…' : 'Send'}
          </button>
        </>
      )}
      {problem && <Problem>{problem}</Problem>}
    </form>
  );
}
