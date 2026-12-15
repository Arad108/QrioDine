'use client';

import { useState } from 'react';
import { Button } from '@qriodine/ui';
import {
  Badge,
  Empty,
  Form,
  formatDate,
  formatMoney,
  Loaded,
  Modal,
  Notice,
  Page,
  SelectField,
  TextField,
  Toggle,
  useAction,
  useFeedback,
  useLoad,
  useSession,
} from '@qriodine/ui/portal';
import { useRestaurant } from '@/components/RestaurantApp';
import { ME, Menu, Offer } from '@/lib/types';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function OffersPage() {
  const { restaurant } = useRestaurant();
  const source = useLoad<Offer[]>(`${ME}/offers`);
  const [editing, setEditing] = useState<Offer | 'new' | null>(null);
  const isIncluded = restaurant.subscription?.plan.couponsEnabled ?? false;

  return (
    <Page
      title="Offers"
      intro="Discounts guests get with a code, or without doing anything. Only one offer applies to an order."
      actions={
        <Button size="sm" disabled={!isIncluded} onClick={() => setEditing('new')}>
          Add offer
        </Button>
      }
    >
      {!isIncluded && <Notice>Your plan does not include offers. Contact QrioDine to add them.</Notice>}
      <Loaded source={source}>
        {(offers) =>
          offers.length === 0 ? (
            <Empty title="No offers yet" />
          ) : (
            <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {offers.map((offer) => (
                <li key={offer.id}>
                  <button
                    type="button"
                    onClick={() => setEditing(offer)}
                    className="flex h-full w-full flex-col items-start gap-2 rounded-2xl bg-[var(--color-deep-navy)] p-5 text-left transition hover:brightness-125 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-qrio-teal)]"
                  >
                    <span className="flex w-full items-start justify-between gap-3">
                      <span className="font-heading font-semibold">{offer.name}</span>
                      <OfferState offer={offer} />
                    </span>
                    <span className="text-sm">{describe(offer, restaurant.currency)}</span>
                    <span className="text-sm text-[var(--color-soft-gray)]">
                      {offer.code ? `Code ${offer.code}` : 'Applies by itself'} · used{' '}
                      {offer.usageCount}
                      {offer.usageLimit ? ` of ${offer.usageLimit}` : ''} times
                    </span>
                    {(offer.startAt || offer.endAt) && (
                      <span className="text-sm text-[var(--color-soft-gray)]">
                        {offer.startAt ? `From ${formatDate(offer.startAt)}` : ''}
                        {offer.endAt ? ` until ${formatDate(offer.endAt)}` : ''}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )
        }
      </Loaded>
      {editing && (
        <OfferForm
          offer={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={source.reload}
        />
      )}
    </Page>
  );
}

function OfferState({ offer }: { offer: Offer }) {
  if (!offer.isActive) return <Badge>Off</Badge>;
  const now = Date.now();
  if (offer.endAt && Date.parse(offer.endAt) < now) return <Badge>Ended</Badge>;
  if (offer.startAt && Date.parse(offer.startAt) > now) return <Badge tone="teal">Coming up</Badge>;
  if (offer.usageLimit && offer.usageCount >= offer.usageLimit) return <Badge>Used up</Badge>;
  return <Badge tone="good">On</Badge>;
}

function describe(offer: Offer, currency: string): string {
  const value =
    offer.type === 'percentage' ? `${Number(offer.value)}% off` : `${formatMoney(offer.value, currency)} off`;
  const on = { all: 'the whole order', category: 'chosen categories', item: 'chosen dishes' }[
    offer.applicableTo
  ];
  const minimum =
    Number(offer.minOrderAmount) > 0 ? `, from ${formatMoney(offer.minOrderAmount, currency)}` : '';
  return `${value} ${on}${minimum}`;
}

/** An instant as the day it falls on here, for a date input. */
const toDay = (instant: string | null) =>
  instant ? new Intl.DateTimeFormat('en-CA').format(new Date(instant)) : '';

function OfferForm({
  offer,
  onClose,
  onSaved,
}: {
  offer: Offer | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { api } = useSession();
  const { confirm, toast } = useFeedback();
  const { run, busy } = useAction();
  const menu = useLoad<Menu>(`${ME}/menu`);
  const [form, setForm] = useState({
    name: offer?.name ?? '',
    type: offer?.type ?? ('percentage' as Offer['type']),
    value: offer ? String(Number(offer.value)) : '',
    code: offer?.code ?? '',
    minOrderAmount: String(Number(offer?.minOrderAmount ?? 0)),
    maxDiscountAmount: offer?.maxDiscountAmount ? String(Number(offer.maxDiscountAmount)) : '',
    applicableTo: offer?.applicableTo ?? ('all' as Offer['applicableTo']),
    categoryIds: offer?.categoryIds ?? [],
    itemIds: offer?.itemIds ?? [],
    isFirstOrder: offer?.customerEligibility === 'first_order',
    startDay: toDay(offer?.startAt ?? null),
    endDay: toDay(offer?.endAt ?? null),
    daysOfWeek: offer?.daysOfWeek ?? [],
    timeStart: offer?.timeStart ?? '',
    timeEnd: offer?.timeEnd ?? '',
    usageLimit: offer?.usageLimit ? String(offer.usageLimit) : '',
    perCustomerLimit: String(offer?.perCustomerLimit ?? 0),
    isActive: offer?.isActive ?? true,
  });
  const set = (change: Partial<typeof form>) => setForm((old) => ({ ...old, ...change }));
  const needsPhone = form.isFirstOrder || Number(form.perCustomerLimit) > 0;
  const flip = <T,>(list: T[], value: T) =>
    list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value];

  async function save() {
    const { isFirstOrder, startDay, endDay, usageLimit, perCustomerLimit, ...rest } = form;
    const body = {
      ...rest,
      categoryIds: form.applicableTo === 'category' ? form.categoryIds : [],
      itemIds: form.applicableTo === 'item' ? form.itemIds : [],
      customerEligibility: isFirstOrder ? 'first_order' : 'all',
      startAt: startDay ? new Date(`${startDay}T00:00:00`).toISOString() : null,
      endAt: endDay ? new Date(`${endDay}T23:59:59`).toISOString() : null,
      usageLimit: usageLimit ? Number(usageLimit) : null,
      perCustomerLimit: Number(perCustomerLimit),
    };
    if (form.applicableTo === 'category' && form.categoryIds.length === 0) {
      throw new Error('Choose at least one category.');
    }
    if (form.applicableTo === 'item' && form.itemIds.length === 0) {
      throw new Error('Choose at least one dish.');
    }
    if (offer) await api.put(`${ME}/offers/${offer.id}`, body);
    else await api.post(`${ME}/offers`, body);
    await onSaved();
    toast('Offer saved');
    onClose();
  }

  const choices =
    form.applicableTo === 'category'
      ? (menu.data?.categories ?? [])
      : (menu.data?.categories.flatMap(({ items }) => items) ?? []);
  const chosen = form.applicableTo === 'category' ? form.categoryIds : form.itemIds;

  return (
    <Modal title={offer ? 'Edit offer' : 'Add offer'} width="40rem" onClose={onClose}>
      <Form submitLabel="Save offer" onCancel={onClose} onSubmit={save}>
        <TextField
          label="Name guests see"
          required
          maxLength={255}
          value={form.name}
          onChange={(event) => set({ name: event.target.value })}
        />
        <div className="flex flex-col gap-4 sm:flex-row">
          <SelectField
            label="Discount"
            value={form.type}
            onChange={(event) => set({ type: event.target.value as Offer['type'] })}
            options={[
              { value: 'percentage', label: 'Percent off' },
              { value: 'flat', label: 'Amount off' },
            ]}
          />
          <TextField
            label={form.type === 'percentage' ? 'Percent' : 'Amount'}
            required
            inputMode="decimal"
            value={form.value}
            onChange={(event) => set({ value: event.target.value })}
          />
          {form.type === 'percentage' && (
            <TextField
              label="At most"
              inputMode="decimal"
              placeholder="No limit"
              value={form.maxDiscountAmount}
              onChange={(event) => set({ maxDiscountAmount: event.target.value })}
            />
          )}
        </div>
        <div className="flex flex-col gap-4 sm:flex-row">
          <TextField
            label="Code (optional)"
            placeholder="WELCOME10"
            maxLength={20}
            hint="Leave empty to give the discount to everyone by itself."
            value={form.code}
            onChange={(event) => set({ code: event.target.value.toUpperCase() })}
          />
          <TextField
            label="Smallest order"
            inputMode="decimal"
            required
            value={form.minOrderAmount}
            onChange={(event) => set({ minOrderAmount: event.target.value })}
          />
        </div>
        <SelectField
          label="Applies to"
          value={form.applicableTo}
          onChange={(event) => set({ applicableTo: event.target.value as Offer['applicableTo'] })}
          options={[
            { value: 'all', label: 'The whole order' },
            { value: 'category', label: 'Some categories' },
            { value: 'item', label: 'Some dishes' },
          ]}
        />
        {form.applicableTo !== 'all' && (
          <fieldset className="max-h-48 space-y-2 overflow-y-auto rounded-xl bg-white/5 p-4 text-sm">
            <legend className="sr-only">Choose what the offer applies to</legend>
            {choices.map(({ id, name }) => (
              <label key={id} className="flex items-center gap-3">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[var(--color-qrio-teal)]"
                  checked={chosen.includes(id)}
                  onChange={() =>
                    set(
                      form.applicableTo === 'category'
                        ? { categoryIds: flip(form.categoryIds, id) }
                        : { itemIds: flip(form.itemIds, id) },
                    )
                  }
                />
                {name}
              </label>
            ))}
          </fieldset>
        )}

        <details className="rounded-xl bg-white/5 p-4" open={Boolean(offer)}>
          <summary className="cursor-pointer text-sm font-medium">Dates, times and limits</summary>
          <div className="mt-4 space-y-4">
            <div className="flex gap-4">
              <TextField
                label="First day"
                type="date"
                value={form.startDay}
                onChange={(event) => set({ startDay: event.target.value })}
              />
              <TextField
                label="Last day"
                type="date"
                min={form.startDay}
                value={form.endDay}
                onChange={(event) => set({ endDay: event.target.value })}
              />
            </div>
            <div className="flex gap-4">
              <TextField
                label="From"
                type="time"
                value={form.timeStart}
                onChange={(event) => set({ timeStart: event.target.value })}
              />
              <TextField
                label="Until"
                type="time"
                value={form.timeEnd}
                onChange={(event) => set({ timeEnd: event.target.value })}
              />
            </div>
            <fieldset>
              <legend className="mb-2 text-sm text-[var(--color-soft-gray)]">
                Days (none ticked means every day)
              </legend>
              <div className="flex flex-wrap gap-2">
                {DAYS.map((day, index) => (
                  <button
                    key={day}
                    type="button"
                    aria-pressed={form.daysOfWeek.includes(index)}
                    onClick={() => set({ daysOfWeek: flip(form.daysOfWeek, index) })}
                    className="rounded-lg bg-white/10 px-3 py-2 text-sm aria-pressed:bg-[var(--color-qrio-teal)] aria-pressed:font-medium aria-pressed:text-[var(--color-midnight-navy)]"
                  >
                    {day}
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="flex gap-4">
              <TextField
                label="Uses in total"
                type="number"
                min={1}
                placeholder="No limit"
                value={form.usageLimit}
                onChange={(event) => set({ usageLimit: event.target.value })}
              />
              <TextField
                label="Uses per guest"
                type="number"
                min={0}
                max={1000}
                required
                hint="0 means no limit."
                value={form.perCustomerLimit}
                onChange={(event) => set({ perCustomerLimit: event.target.value })}
              />
            </div>
            <Toggle
              label="Only for a guest’s first order"
              checked={form.isFirstOrder}
              onChange={(isFirstOrder) => set({ isFirstOrder })}
            />
            {needsPhone && (
              <p className="text-sm text-[var(--color-soft-gray)]">
                Guests must give a phone number to use this offer.
              </p>
            )}
          </div>
        </details>
        <Toggle label="Offer is on" checked={form.isActive} onChange={(isActive) => set({ isActive })} />
      </Form>
      {offer && (
        <Button
          size="sm"
          variant="ghost"
          className="mt-2 !px-0 text-[#FF9B9B]"
          disabled={busy}
          onClick={async () => {
            const isSure = await confirm({
              title: `Delete ${offer.name}?`,
              text: 'Orders that already used it keep their discount.',
              action: 'Delete offer',
            });
            if (!isSure) return;
            const isDeleted = await run(async () => {
              await api.delete(`${ME}/offers/${offer.id}`);
              await onSaved();
            }, 'Offer deleted');
            if (isDeleted) onClose();
          }}
        >
          Delete offer
        </Button>
      )}
    </Modal>
  );
}
