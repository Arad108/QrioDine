'use client';

import { useDeferredValue, useState } from 'react';
import { Button } from '@qriodine/ui';
import {
  Badge,
  Card,
  Empty,
  Form,
  formatDate,
  formatDateTime,
  formatMoney,
  formatNumber,
  Loaded,
  Modal,
  Notice,
  Page,
  SelectField,
  Table,
  TextField,
  Toggle,
  useAction,
  useFeedback,
  useLoad,
  useSession,
} from '@qriodine/ui/portal';
import { useRestaurant } from '@/components/RestaurantApp';
import { Loyalty, ME, Menu, Reward } from '@/lib/types';

interface Guest {
  id: string;
  name: string | null;
  phone: string;
  totalOrders: number;
  totalSpent: string;
  lastOrderAt: string | null;
  loyaltyAccount: { pointsBalance: number; lifetimePointsEarned: number } | null;
}

export default function GuestsPage() {
  const { restaurant } = useRestaurant();
  const loyalty = useLoad<Loyalty>(`${ME}/loyalty`);
  const [search, setSearch] = useState('');
  const text = useDeferredValue(search.trim());
  const guests = useLoad<Guest[]>(
    `${ME}/customers${text ? `?${new URLSearchParams({ search: text })}` : ''}`,
  );
  const [opened, setOpened] = useState<Guest | null>(null);
  const isIncluded = restaurant.subscription?.plan.loyaltyEnabled ?? false;

  return (
    <Page
      title="Guests & points"
      intro="Guests who leave a phone number earn points when their order is paid. Your staff use the points for them from the order screen."
    >
      {!isIncluded && (
        <Notice>Your plan does not include points. Contact QrioDine to add them.</Notice>
      )}
      <Loaded source={loyalty}>
        {(data) => (
          <div className="mb-8 grid items-start gap-5 lg:grid-cols-2">
            <PointsRules loyalty={data} isIncluded={isIncluded} onSaved={loyalty.reload} />
            <Rewards loyalty={data} isIncluded={isIncluded} onSaved={loyalty.reload} />
          </div>
        )}
      </Loaded>

      <h2 className="mb-3 font-heading text-lg font-semibold">Guests</h2>
      <div className="mb-4 max-w-sm">
        <TextField
          label="Name or phone"
          type="search"
          maxLength={50}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>
      <Loaded source={guests}>
        {(list) =>
          list.length === 0 ? (
            <Empty title="No guests found">
              Guests appear here after they order with a phone number.
            </Empty>
          ) : (
            <Table head={['Guest', 'Phone', 'Orders', 'Spent', 'Points', 'Last order']}>
              {list.map((guest) => (
                <tr key={guest.id}>
                  <td>
                    <button
                      type="button"
                      onClick={() => setOpened(guest)}
                      className="text-left font-medium text-[var(--color-aqua-teal)] hover:underline"
                    >
                      {guest.name ?? 'No name'}
                    </button>
                  </td>
                  <td className="whitespace-nowrap tabular-nums">{guest.phone}</td>
                  <td className="tabular-nums">{guest.totalOrders}</td>
                  <td className="whitespace-nowrap tabular-nums">
                    {formatMoney(guest.totalSpent, restaurant.currency)}
                  </td>
                  <td className="tabular-nums">
                    {formatNumber(guest.loyaltyAccount?.pointsBalance ?? 0)}
                  </td>
                  <td className="whitespace-nowrap">{formatDate(guest.lastOrderAt)}</td>
                </tr>
              ))}
            </Table>
          )
        }
      </Loaded>
      {opened && (
        <GuestDialog guest={opened} onClose={() => setOpened(null)} onSaved={guests.reload} />
      )}
    </Page>
  );
}

interface SectionProps {
  loyalty: Loyalty;
  isIncluded: boolean;
  onSaved: () => Promise<void>;
}

function PointsRules({ loyalty: { config }, isIncluded, onSaved }: SectionProps) {
  const { api } = useSession();
  const { toast } = useFeedback();
  const [form, setForm] = useState({
    isEnabled: config?.isEnabled ?? false,
    earnPointsPerAmount: String(Number(config?.earnPointsPerAmount ?? 1)),
    earnAmountDivisor: String(Number(config?.earnAmountDivisor ?? 10)),
    minOrderAmountToEarn: String(Number(config?.minOrderAmountToEarn ?? 0)),
  });
  const field = (label: string, name: Exclude<keyof typeof form, 'isEnabled'>) => (
    <TextField
      label={label}
      inputMode="decimal"
      required
      value={form[name]}
      onChange={(event) => setForm({ ...form, [name]: event.target.value })}
    />
  );
  return (
    <Card title="How guests earn">
      <Form
        submitLabel="Save"
        onSubmit={async () => {
          await api.put(`${ME}/loyalty/config`, form);
          await onSaved();
          toast('Points rules saved');
        }}
      >
        <Toggle
          label="Give points"
          checked={form.isEnabled}
          disabled={!isIncluded && !form.isEnabled}
          onChange={(isEnabled) => setForm({ ...form, isEnabled })}
        />
        <div className="flex gap-4">
          {field('Points given', 'earnPointsPerAmount')}
          {field('For every ₹ spent', 'earnAmountDivisor')}
        </div>
        {field('Smallest order that earns points (₹)', 'minOrderAmountToEarn')}
      </Form>
    </Card>
  );
}

function Rewards({ loyalty, isIncluded, onSaved }: SectionProps) {
  const { restaurant } = useRestaurant();
  const [editing, setEditing] = useState<Reward | 'new' | null>(null);
  const worth = (reward: Reward) => {
    if (reward.rewardType === 'free_item') return `Free ${reward.freeItem?.name ?? 'dish'}`;
    return reward.rewardType === 'flat_discount'
      ? `${formatMoney(reward.rewardValue, restaurant.currency)} off`
      : `${Number(reward.rewardValue)}% off`;
  };
  return (
    <Card
      title="Rewards"
      actions={
        <Button size="sm" variant="secondary" disabled={!isIncluded} onClick={() => setEditing('new')}>
          Add reward
        </Button>
      }
    >
      {loyalty.rewards.length === 0 ? (
        <p className="text-sm text-[var(--color-soft-gray)]">
          No rewards yet. Add what guests can get for their points.
        </p>
      ) : (
        <ul className="divide-y divide-white/5">
          {loyalty.rewards.map((reward) => (
            <li key={reward.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="flex items-center gap-2 font-medium">
                  <span className="truncate">{reward.name}</span>
                  {!reward.isActive && <Badge>Off</Badge>}
                </p>
                <p className="text-sm text-[var(--color-soft-gray)]">
                  {formatNumber(reward.pointsRequired)} points · {worth(reward)}
                </p>
              </div>
              <Button size="sm" variant="ghost" onClick={() => setEditing(reward)}>
                Edit
              </Button>
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <RewardForm
          reward={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={onSaved}
        />
      )}
    </Card>
  );
}

function RewardForm({
  reward,
  onClose,
  onSaved,
}: {
  reward: Reward | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { api } = useSession();
  const { run, busy } = useAction();
  const menu = useLoad<Menu>(`${ME}/menu`);
  const [form, setForm] = useState({
    name: reward?.name ?? '',
    pointsRequired: String(reward?.pointsRequired ?? ''),
    rewardType: reward?.rewardType ?? ('flat_discount' as Reward['rewardType']),
    rewardValue: reward ? String(Number(reward.rewardValue)) : '',
    freeItemId: reward?.freeItemId ?? '',
    isActive: reward?.isActive ?? true,
  });
  const set = (change: Partial<typeof form>) => setForm((old) => ({ ...old, ...change }));
  const isFree = form.rewardType === 'free_item';
  const url = `${ME}/loyalty/rewards`;

  return (
    <Modal title={reward ? 'Edit reward' : 'Add reward'} onClose={onClose}>
      <Form
        submitLabel="Save reward"
        onCancel={onClose}
        onSubmit={async () => {
          const { rewardValue, freeItemId, ...rest } = form;
          const body = {
            ...rest,
            pointsRequired: Number(form.pointsRequired),
            ...(isFree ? { freeItemId } : { rewardValue }),
          };
          if (reward) await api.put(`${url}/${reward.id}`, body);
          else await api.post(url, body);
          await onSaved();
          onClose();
        }}
      >
        <TextField
          label="Name"
          required
          maxLength={255}
          value={form.name}
          onChange={(event) => set({ name: event.target.value })}
        />
        <TextField
          label="Points needed"
          type="number"
          min={1}
          required
          value={form.pointsRequired}
          onChange={(event) => set({ pointsRequired: event.target.value })}
        />
        <SelectField
          label="Guest gets"
          value={form.rewardType}
          onChange={(event) => set({ rewardType: event.target.value as Reward['rewardType'] })}
          options={[
            { value: 'flat_discount', label: 'Amount off the bill' },
            { value: 'percentage_discount', label: 'Percent off the bill' },
            { value: 'free_item', label: 'A free dish' },
          ]}
        />
        {isFree ? (
          <SelectField
            label="Which dish"
            required
            value={form.freeItemId}
            onChange={(event) => set({ freeItemId: event.target.value })}
            options={[
              { value: '', label: 'Choose a dish' },
              ...(menu.data?.categories.flatMap(({ items }) =>
                items.map(({ id, name }) => ({ value: id, label: name })),
              ) ?? []),
            ]}
          />
        ) : (
          <TextField
            label={form.rewardType === 'flat_discount' ? 'Amount' : 'Percent'}
            required
            inputMode="decimal"
            value={form.rewardValue}
            onChange={(event) => set({ rewardValue: event.target.value })}
          />
        )}
        <Toggle label="Reward is on" checked={form.isActive} onChange={(isActive) => set({ isActive })} />
      </Form>
      {reward && (
        <Button
          size="sm"
          variant="ghost"
          className="mt-2 !px-0 text-[#FF9B9B]"
          disabled={busy}
          onClick={async () => {
            const isDeleted = await run(async () => {
              await api.delete(`${url}/${reward.id}`);
              await onSaved();
            }, 'Reward deleted');
            if (isDeleted) onClose();
          }}
        >
          Delete reward
        </Button>
      )}
    </Modal>
  );
}

function GuestDialog({
  guest,
  onClose,
  onSaved,
}: {
  guest: Guest;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { api } = useSession();
  const { toast } = useFeedback();
  const url = `${ME}/customers/${guest.id}/points`;
  const history = useLoad<
    { id: string; points: number; balanceAfter: number; description: string | null; createdAt: string }[]
  >(url);
  const [points, setPoints] = useState('');
  const [reason, setReason] = useState('');
  const balance = history.data?.[0]?.balanceAfter ?? guest.loyaltyAccount?.pointsBalance ?? 0;

  return (
    <Modal title={guest.name ?? guest.phone} onClose={onClose}>
      <p className="mb-5 text-sm text-[var(--color-soft-gray)]">
        {guest.phone} · <strong>{formatNumber(balance)} points</strong>
      </p>
      <Loaded source={history}>
        {(entries) =>
          entries.length === 0 ? (
            <p className="text-sm text-[var(--color-soft-gray)]">No points yet.</p>
          ) : (
            <ul className="max-h-64 divide-y divide-white/5 overflow-y-auto text-sm">
              {entries.map((entry) => (
                <li key={entry.id} className="flex justify-between gap-4 py-2.5">
                  <span>
                    {entry.description}
                    <span className="block text-xs text-[var(--color-soft-gray)]">
                      {formatDateTime(entry.createdAt)}
                    </span>
                  </span>
                  <span className="font-medium tabular-nums">
                    {entry.points > 0 ? `+${entry.points}` : `−${-entry.points}`}
                  </span>
                </li>
              ))}
            </ul>
          )
        }
      </Loaded>
      <div className="mt-5 border-t border-white/10 pt-5">
        <Form
          submitLabel="Change points"
          onSubmit={async () => {
            await api.post(url, { points: Number(points), reason });
            await Promise.all([history.reload(), onSaved()]);
            setPoints('');
            setReason('');
            toast('Points changed');
          }}
        >
          <div className="flex gap-4">
            <div className="w-28">
              <TextField
                label="Points"
                type="number"
                required
                placeholder="50 or -50"
                value={points}
                onChange={(event) => setPoints(event.target.value)}
              />
            </div>
            <TextField
              label="Reason"
              required
              maxLength={200}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </div>
        </Form>
      </div>
    </Modal>
  );
}
