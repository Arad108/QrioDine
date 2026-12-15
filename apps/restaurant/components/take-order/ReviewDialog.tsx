'use client';

import { useEffect, useState } from 'react';
import { Button } from '@qriodine/ui';
import {
  ApiError,
  Form,
  formatMoney,
  messageOf,
  Modal,
  Notice,
  TextareaField,
  TextField,
  useSession,
} from '@qriodine/ui/portal';
import {
  type CartLine,
  findItem,
  lineKey,
  optionNames,
  setLineQuantity,
  unitPaise,
} from '@qriodine/utils';
import { ME, Order, OrderMenu, Quote } from '@/lib/types';
import { Amount } from '../orders';
import type { Draft, OrderRequest } from './draft';
import { Stepper } from './Stepper';

interface ReviewDialogProps {
  tableId: string;
  tableName: string;
  menu: OrderMenu;
  lines: CartLine[];
  /** See Draft.unanswered. */
  unanswered: OrderRequest | null;
  onSave: (draft: Draft) => void;
  /** A dish sold out or changed: load the menu again. */
  onMenuStale: () => void;
  onPlaced: (order: Order) => void;
  onClose: () => void;
}

/** crypto.randomUUID is missing when a tablet opens the dashboard without https. */
function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}

const looksLikePhone = (phone: string) => phone.replace(/\D/g, '').length >= 10;

/** The order read back before it is sent. The total comes from the server. */
export function ReviewDialog(props: ReviewDialogProps) {
  const { tableId, tableName, menu, lines, unanswered, onSave, onMenuStale } = props;
  const { api } = useSession();
  const [note, setNote] = useState('');
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteProblem, setQuoteProblem] = useState<string | null>(null);
  const [sendProblem, setSendProblem] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [tries, setTries] = useState(0);

  const url = `${ME}/tables/${tableId}`;
  const cart = {
    items: lines,
    ...(code.trim() ? { couponCode: code.trim() } : {}),
    ...(looksLikePhone(phone) ? { phone: phone.trim() } : {}),
  };
  const cartText = JSON.stringify(cart);

  useEffect(() => {
    if (unanswered) return;
    let isCurrent = true;
    setQuote(null);
    setQuoteProblem(null);
    const timer = setTimeout(async () => {
      try {
        const next = await api.post<Quote>(`${url}/quote`, JSON.parse(cartText) as object);
        if (isCurrent) setQuote(next);
      } catch (error) {
        if (!isCurrent) return;
        setQuoteProblem(messageOf(error));
        if (error instanceof ApiError && error.code === 'ITEM_UNAVAILABLE') onMenuStale();
      }
    }, 400);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [api, url, cartText, unanswered, tries, onMenuStale]);

  async function send(request: OrderRequest) {
    setIsSending(true);
    setSendProblem(null);
    onSave({ lines, unanswered: request });
    try {
      props.onPlaced(await api.post<Order>(`${url}/orders`, request));
    } catch (error) {
      setIsSending(false);
      // Without a code it was the connection, so the order may or may not have arrived.
      if (!(error instanceof ApiError && error.code)) return;
      setSendProblem(error.message);
      onSave({ lines, unanswered: null }); // which also asks for the total again
    }
  }

  const money = (amount: string | number) => formatMoney(amount, menu.currency);

  if (unanswered) {
    return (
      <Modal title={`Order for ${tableName}`} onClose={props.onClose}>
        {isSending ? (
          <p role="status" className="py-6 text-center text-[var(--color-soft-gray)]">
            Sending the order…
          </p>
        ) : (
          <>
            <p role="alert" className="leading-relaxed">
              The connection dropped, so we do not know yet if the kitchen got this order. Send it
              again: it will not be ordered twice.
            </p>
            <Button className="mt-6 w-full" onClick={() => void send(unanswered)}>
              Send again
            </Button>
          </>
        )}
      </Modal>
    );
  }

  return (
    <Modal title={`Order for ${tableName}`} onClose={props.onClose}>
      {sendProblem && <Notice tone="bad">{sendProblem}</Notice>}
      <ul className="mb-5 divide-y divide-white/10">
        {lines.map((line) => {
          const dish = findItem(menu, line.menuItemId);
          if (!dish) return null;
          const choices = optionNames(dish, line.optionIds);
          return (
            <li key={lineKey(line)} className="flex items-center justify-between gap-4 py-3">
              <div className="min-w-0">
                <p className="font-medium leading-snug">{dish.name}</p>
                <p className="text-sm text-[var(--color-soft-gray)]">
                  {choices.length > 0 && `${choices.join(', ')} · `}
                  {money((unitPaise(dish, line.optionIds) * line.quantity) / 100)}
                </p>
              </div>
              <Stepper
                name={dish.name}
                quantity={line.quantity}
                onChange={(quantity) =>
                  onSave({ lines: setLineQuantity(lines, line, quantity), unanswered: null })
                }
              />
            </li>
          );
        })}
      </ul>
      <Form
        submitLabel={quote ? `Send to kitchen · ${money(quote.total)}` : 'Send to kitchen'}
        onSubmit={async () => {
          if (phone.trim() && !looksLikePhone(phone)) throw new Error('Check the phone number.');
          if (!quote) throw new Error('Wait for the total, then send it.');
          await send({
            ...cart,
            idempotencyKey: newId(),
            expectedTotal: quote.total,
            ...(name.trim() ? { name: name.trim() } : {}),
            ...(note.trim() ? { note: note.trim() } : {}),
          });
        }}
      >
        <TextareaField
          label="Note for the kitchen (optional)"
          maxLength={500}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        <details>
          <summary className="cursor-pointer py-2 text-sm text-[var(--color-aqua-teal)]">
            Add the guest’s phone or an offer code
          </summary>
          <div className="mt-3 space-y-4">
            <div className="flex flex-col gap-4 sm:flex-row">
              <TextField
                label="Guest’s phone"
                type="tel"
                autoComplete="off"
                maxLength={20}
                hint="For points and some offers."
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
              />
              <TextField
                label="Guest’s name"
                autoComplete="off"
                maxLength={100}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <TextField
              label="Offer code"
              autoCapitalize="characters"
              autoComplete="off"
              maxLength={20}
              value={code}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
            />
          </div>
        </details>
        {quoteProblem && (
          <Notice tone="bad">
            <span className="mr-3">{quoteProblem}</span>
            <button
              type="button"
              className="font-semibold underline"
              onClick={() => setTries((count) => count + 1)}
            >
              Try again
            </button>
          </Notice>
        )}
        {quote && (
          <dl className="space-y-1 border-t border-white/10 pt-4 text-sm">
            <Amount label="Dishes" value={money(quote.subtotal)} />
            {quote.discount && (
              <Amount label={quote.discount.name} value={`−${money(quote.discount.amount)}`} />
            )}
            {Number(quote.tax) > 0 && <Amount label="GST" value={money(quote.tax)} />}
            <div className="flex justify-between pt-1 text-lg font-semibold">
              <dt>Total</dt>
              <dd>{money(quote.total)}</dd>
            </div>
          </dl>
        )}
      </Form>
    </Modal>
  );
}
