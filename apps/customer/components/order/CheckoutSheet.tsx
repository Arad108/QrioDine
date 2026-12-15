'use client';

import { useEffect, useState } from 'react';
import {
  ApiError,
  type CartRequest,
  fetchQuote,
  type GuestOrder,
  newId,
  type OrderRequest,
  placeOrder,
  type Quote,
  type TableData,
} from '@/lib/api';
import { type CartLine, findItem, formatPrice, lineKey, optionNames, setLineQuantity, unitPaise } from '@qriodine/utils';
import { loadDetails, saveDetails } from '@/lib/guest-storage';
import { BottomSheet, FIELD, PRIMARY, Problem, Stepper } from './BottomSheet';

interface CheckoutSheetProps {
  token: string;
  table: TableData;
  lines: CartLine[];
  onLinesChange: (lines: CartLine[]) => void;
  /** See GuestVisit.unanswered. */
  unanswered: OrderRequest | null;
  onUnanswered: (request: OrderRequest | null) => void;
  /** A dish sold out or changed: load the menu again. */
  onMenuStale: () => void;
  onPlaced: (order: GuestOrder) => void;
  onClose: () => void;
}

const looksLikePhone = (phone: string) => phone.replace(/\D/g, '').length >= 10;

/** The order before it is sent. Every amount here comes from the server. */
export function CheckoutSheet(props: CheckoutSheetProps) {
  const { token, table, lines, unanswered, onUnanswered, onMenuStale } = props;
  const { menu, context } = table;
  const { requirePhone, loyalty } = context.ordering;
  const [details, setDetails] = useState(loadDetails);
  const [note, setNote] = useState('');
  const [codeInput, setCodeInput] = useState('');
  const [code, setCode] = useState('');
  const [codeProblem, setCodeProblem] = useState<string | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [hasQuoteFailed, setHasQuoteFailed] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [refreshes, setRefreshes] = useState(0);

  const phone = looksLikePhone(details.phone) ? details.phone.trim() : '';
  const request: CartRequest = {
    items: lines.map(({ menuItemId, optionIds, quantity }) => ({ menuItemId, optionIds, quantity })),
    ...(code ? { couponCode: code } : {}),
    ...(phone ? { phone } : {}),
  };
  const requestText = JSON.stringify(request);

  useEffect(() => {
    if (unanswered) return;
    const stop = new AbortController();
    setQuote(null);
    setHasQuoteFailed(false);
    const timer = setTimeout(async () => {
      try {
        const next = await fetchQuote(token, JSON.parse(requestText) as CartRequest, stop.signal);
        if (!stop.signal.aborted) setQuote(next);
      } catch (error) {
        if (stop.signal.aborted || !(error instanceof ApiError)) return;
        if (code && (error.code.startsWith('COUPON_') || error.code === 'PHONE_REQUIRED')) {
          setCodeProblem(error.message);
          setCode(''); // asks for the price again, without the code
          return;
        }
        setProblem(error.message);
        setHasQuoteFailed(true);
        if (error.code === 'ITEM_UNAVAILABLE') onMenuStale();
      }
    }, 350);
    return () => {
      stop.abort();
      clearTimeout(timer);
    };
  }, [token, requestText, code, unanswered, refreshes, onMenuStale]);

  async function send(order: OrderRequest) {
    setIsSending(true);
    setProblem(null);
    onUnanswered(order);
    try {
      const placed = await placeOrder(token, order);
      saveDetails(details);
      props.onPlaced(placed);
    } catch (error) {
      const { code: reason, message } = error as ApiError;
      setIsSending(false);
      if (reason === 'NETWORK') return; // still unanswered: the sheet offers to try again
      onUnanswered(null);
      setProblem(message);
      if (reason === 'ITEM_UNAVAILABLE') onMenuStale();
      setRefreshes((count) => count + 1);
    }
  }

  if (unanswered) {
    return (
      <BottomSheet
        title="Your order"
        onClose={props.onClose}
        footer={
          <button
            type="button"
            className={PRIMARY}
            disabled={isSending}
            onClick={() => void send(unanswered)}
          >
            {isSending ? 'Sending your order…' : 'Try again'}
          </button>
        }
      >
        {isSending ? (
          <p role="status" className="py-6 text-center text-[var(--color-soft-gray)]">
            Please keep this page open.
          </p>
        ) : (
          <p role="alert" className="py-4 leading-relaxed">
            The connection dropped, so we do not know yet if the restaurant got your order. Try again:
            it will not be ordered twice.
          </p>
        )}
      </BottomSheet>
    );
  }

  const price = (amount: string) => formatPrice(amount, menu.currency);
  const missingPhone = requirePhone && !phone;

  return (
    <BottomSheet
      title={`Your order · ${context.table.name}`}
      onClose={props.onClose}
      footer={
        hasQuoteFailed ? (
          <button
            type="button"
            className={PRIMARY}
            onClick={() => {
              setProblem(null);
              setRefreshes((count) => count + 1);
            }}
          >
            Try again
          </button>
        ) : (
          <button
            type="submit"
            form="checkout"
            className={PRIMARY}
            disabled={!quote || lines.length === 0}
          >
            {quote ? `Place order · ${price(quote.total)}` : 'Working out the total…'}
          </button>
        )
      }
    >
      <form
        id="checkout"
        className="space-y-6"
        onSubmit={(event) => {
          event.preventDefault();
          if (!quote) return;
          if (missingPhone) return setProblem('Please add your phone number to order.');
          void send({
            ...request,
            idempotencyKey: newId(),
            expectedTotal: quote.total,
            ...(details.name.trim() ? { name: details.name.trim() } : {}),
            ...(note.trim() ? { note: note.trim() } : {}),
          });
        }}
      >
        {problem && <Problem>{problem}</Problem>}
        {lines.length === 0 ? (
          <p className="text-[var(--color-soft-gray)]">Your order is empty.</p>
        ) : (
          <ul className="divide-y divide-white/10">
            {lines.map((line) => {
              const item = findItem(menu, line.menuItemId);
              if (!item) return null;
              const choices = optionNames(item, line.optionIds);
              return (
                <li key={lineKey(line)} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="font-medium leading-snug">{item.name}</p>
                    {choices.length > 0 && (
                      <p className="text-sm text-[var(--color-soft-gray)]">{choices.join(', ')}</p>
                    )}
                    <p className="mt-0.5 text-sm text-[var(--color-soft-gray)]">
                      {formatPrice(
                        (unitPaise(item, line.optionIds) * line.quantity) / 100,
                        menu.currency,
                      )}
                    </p>
                  </div>
                  <Stepper
                    name={item.name}
                    quantity={line.quantity}
                    onChange={(quantity) => {
                      setProblem(null);
                      props.onLinesChange(setLineQuantity(lines, line, quantity));
                    }}
                  />
                </li>
              );
            })}
          </ul>
        )}

        <label className="block">
          <span className="mb-1.5 block text-sm text-[var(--color-soft-gray)]">
            Note for the kitchen (optional)
          </span>
          <textarea
            rows={2}
            maxLength={500}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            className={`${FIELD} !h-auto py-3`}
          />
        </label>

        <div className="space-y-3">
          <p className="text-sm text-[var(--color-soft-gray)]">
            {requirePhone
              ? 'The restaurant needs your phone number.'
              : loyalty
                ? 'Add your phone number to earn points at this restaurant.'
                : 'Your details (optional)'}
          </p>
          <input
            type="tel"
            autoComplete="tel"
            aria-label="Phone number"
            placeholder="Phone number"
            maxLength={20}
            required={requirePhone}
            value={details.phone}
            onChange={(event) => setDetails({ ...details, phone: event.target.value })}
            className={FIELD}
          />
          <input
            type="text"
            autoComplete="name"
            aria-label="Your name"
            placeholder="Your name"
            maxLength={100}
            value={details.name}
            onChange={(event) => setDetails({ ...details, name: event.target.value })}
            className={FIELD}
          />
        </div>

        <div>
          <div className="flex gap-2">
            <input
              type="text"
              aria-label="Offer code"
              placeholder="Offer code"
              autoCapitalize="characters"
              autoComplete="off"
              maxLength={20}
              value={codeInput}
              onChange={(event) => setCodeInput(event.target.value.toUpperCase())}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return;
                event.preventDefault(); // Enter here means "use this code", not "order"
                setCodeProblem(null);
                setCode(codeInput.trim());
              }}
              className={FIELD}
            />
            <button
              type="button"
              disabled={!codeInput.trim()}
              onClick={() => {
                setCodeProblem(null);
                setCode(codeInput.trim());
              }}
              className="h-12 shrink-0 rounded-xl border border-[var(--color-qrio-teal)] px-5 font-medium text-[var(--color-aqua-teal)] disabled:opacity-40"
            >
              Apply
            </button>
          </div>
          {codeProblem && (
            <p role="alert" className="mt-2 text-sm text-[#ffb0b0]">
              {codeProblem}
            </p>
          )}
        </div>

        {quote && (
          <dl className="space-y-1.5 text-sm text-[var(--color-soft-gray)]">
            <Row label="Dishes" value={price(quote.subtotal)} />
            {quote.discount && (
              <Row label={quote.discount.name} value={`−${price(quote.discount.amount)}`} />
            )}
            {Number(quote.tax) > 0 && <Row label="GST" value={price(quote.tax)} />}
            <div className="flex justify-between pt-1 text-lg font-semibold text-[var(--color-white)]">
              <dt>Total</dt>
              <dd>{price(quote.total)}</dd>
            </div>
          </dl>
        )}
      </form>
    </BottomSheet>
  );
}

export const Row = ({ label, value }: { label: string; value: string }) => (
  <div className="flex justify-between gap-4">
    <dt>{label}</dt>
    <dd>{value}</dd>
  </div>
);
