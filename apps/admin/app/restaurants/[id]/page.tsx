'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { Button } from '@qriodine/ui';
import {
  AddPersonDialog,
  Badge,
  Card,
  Form,
  formatDate,
  formatDateTime,
  formatNumber,
  humanize,
  Loaded,
  Modal,
  Notice,
  Page,
  PeopleTable,
  SecretOnce,
  SelectField,
  Table,
  TextField,
  Toggle,
  useAction,
  useFeedback,
  useLoad,
  useSession,
} from '@qriodine/ui/portal';
import { ActivityList } from '@/components/ActivityList';
import { restaurantAppUrl } from '@/lib/config';
import { AccessKey, Device, Plan, RestaurantDetail, STATUS, SubscriptionStatus, TableQr } from '@/lib/types';

export default function RestaurantPage() {
  const { id } = useParams<{ id: string }>();
  const source = useLoad<RestaurantDetail>(`/admin/restaurants/${id}`);
  const [isAddingOwner, setIsAddingOwner] = useState(false);
  const url = `/admin/restaurants/${id}`;

  return (
    <Page
      title={source.data?.name ?? 'Restaurant'}
      intro={
        source.data
          ? `${formatNumber(source.data.tables)} tables, ${formatNumber(source.data.dishes)} dishes, ${formatNumber(source.data.orders)} orders. Added ${formatDate(source.data.createdAt)}.`
          : undefined
      }
      actions={
        <Button asChild size="sm" variant="secondary">
          <a href={`${restaurantAppUrl}/?restaurant=${id}`} target="_blank" rel="noreferrer">
            Open its dashboard
          </a>
        </Button>
      }
    >
      <Loaded source={source}>
        {(restaurant) => (
          <div className="space-y-6">
            {restaurant.people.every(({ role }) => role !== 'OWNER') && (
              <Notice>
                This restaurant has no owner, so nobody there can sign in. Add one under People.
              </Notice>
            )}
            <div className="grid items-start gap-5 lg:grid-cols-2">
              <Subscription
                key={JSON.stringify(restaurant.subscription)}
                restaurant={restaurant}
                url={url}
                onSaved={source.reload}
              />
              <Details restaurant={restaurant} url={url} onSaved={source.reload} />
            </div>
            <section>
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="font-heading text-lg font-semibold">People</h2>
                <Button size="sm" variant="secondary" onClick={() => setIsAddingOwner(true)}>
                  Add owner
                </Button>
              </div>
              {restaurant.people.length > 0 && (
                <PeopleTable
                  people={restaurant.people}
                  peopleUrl={`${url}/people`}
                  canManage={() => true}
                  onSaved={source.reload}
                />
              )}
            </section>
            <QrCodes url={url} />
            <AccessKeys keys={restaurant.accessKeys} url={url} onSaved={source.reload} />
            <Devices devices={restaurant.licensedDevices} url={url} onSaved={source.reload} />
            <section>
              <h2 className="mb-3 font-heading text-lg font-semibold">Recent activity</h2>
              {/* The key loads it again after each change made above. */}
              <ActivityList key={JSON.stringify(restaurant)} restaurantId={id} />
            </section>
          </div>
        )}
      </Loaded>
      {isAddingOwner && (
        <AddPersonDialog
          title="Add owner"
          addUrl={`${url}/owners`}
          onClose={() => setIsAddingOwner(false)}
          onSaved={source.reload}
        />
      )}
    </Page>
  );
}

interface SectionProps {
  restaurant: RestaurantDetail;
  url: string;
  onSaved: () => Promise<void>;
}

const toDay = (instant: string | null | undefined) =>
  instant ? new Intl.DateTimeFormat('en-CA').format(new Date(instant)) : '';

function Subscription({ restaurant: { subscription }, url, onSaved }: SectionProps) {
  const { api } = useSession();
  const { toast } = useFeedback();
  const plans = useLoad<Plan[]>('/admin/plans');
  const [status, setStatus] = useState<SubscriptionStatus>(subscription?.status ?? 'TRIAL');
  const [planId, setPlanId] = useState(subscription?.planId ?? '');
  const isTrial = status === 'TRIAL';
  const [trialEnds, setTrialEnds] = useState(toDay(subscription?.trialEndsAt));
  const [periodEnds, setPeriodEnds] = useState(toDay(subscription?.currentPeriodEnd));
  const endsAt = isTrial ? trialEnds : periodEnds;

  return (
    <Card
      title="Plan"
      actions={
        subscription && (
          <Badge tone={STATUS[subscription.status].tone}>{STATUS[subscription.status].label}</Badge>
        )
      }
    >
      <Form
        submitLabel="Save plan"
        onSubmit={async () => {
          const end = endsAt ? new Date(`${endsAt}T23:59:59`).toISOString() : null;
          await api.patch(`${url}/subscription`, {
            status,
            planId: planId || undefined,
            ...(isTrial ? { trialEndsAt: end } : { currentPeriodEnd: end }),
          });
          await onSaved();
          toast('Plan saved');
        }}
      >
        <SelectField
          label="Plan"
          required
          value={planId}
          onChange={(event) => setPlanId(event.target.value)}
          options={[
            ...(planId ? [] : [{ value: '', label: 'Choose a plan' }]),
            ...(plans.data ?? []).map(({ id, name }) => ({ value: id, label: name })),
          ]}
        />
        <div className="flex flex-col gap-4 sm:flex-row">
          <SelectField
            label="Status"
            value={status}
            onChange={(event) => setStatus(event.target.value as SubscriptionStatus)}
            options={Object.entries(STATUS).map(([value, { label }]) => ({ value, label }))}
          />
          <TextField
            label={isTrial ? 'Trial ends' : 'Paid until'}
            type="date"
            value={endsAt}
            onChange={(event) =>
              (isTrial ? setTrialEnds : setPeriodEnds)(event.target.value)
            }
          />
        </div>
        {!STATUS[status].isOpen && (
          <p className="text-sm text-[var(--color-warning)]">
            With this status guests cannot open the menu or order.
          </p>
        )}
      </Form>
    </Card>
  );
}

function Details({ restaurant, url, onSaved }: SectionProps) {
  const { api } = useSession();
  const { toast } = useFeedback();
  const [form, setForm] = useState({
    name: restaurant.name,
    city: restaurant.city ?? '',
    phone: restaurant.phone ?? '',
    email: restaurant.email ?? '',
    isActive: restaurant.isActive,
  });
  return (
    <Card title="Details">
      <Form
        submitLabel="Save details"
        onSubmit={async () => {
          await api.patch(url, form);
          await onSaved();
          toast('Details saved');
        }}
      >
        <TextField
          label="Name"
          required
          maxLength={255}
          value={form.name}
          onChange={(event) => setForm({ ...form, name: event.target.value })}
        />
        <div className="flex gap-4">
          <TextField
            label="City"
            maxLength={100}
            value={form.city}
            onChange={(event) => setForm({ ...form, city: event.target.value })}
          />
          <TextField
            label="Phone"
            maxLength={20}
            value={form.phone}
            onChange={(event) => setForm({ ...form, phone: event.target.value })}
          />
        </div>
        <TextField
          label="Contact email"
          type="email"
          maxLength={255}
          value={form.email}
          onChange={(event) => setForm({ ...form, email: event.target.value })}
        />
        <Toggle
          label="Restaurant is on"
          hint="When off, its QR codes say the restaurant is not available."
          checked={form.isActive}
          onChange={(isActive) => setForm({ ...form, isActive })}
        />
      </Form>
    </Card>
  );
}

function AccessKeys({
  keys,
  url,
  onSaved,
}: {
  keys: AccessKey[];
  url: string;
  onSaved: () => Promise<void>;
}) {
  const { api } = useSession();
  const { confirm } = useFeedback();
  const { run, busy } = useAction();
  const [isAdding, setIsAdding] = useState(false);

  return (
    <section>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-heading text-lg font-semibold">Licence keys</h2>
          <p className="text-sm text-[var(--color-soft-gray)]">
            After a restaurant pays you, give it a key. It opens the QrioDine software and adds the days.
          </p>
        </div>
        <Button size="sm" variant="secondary" className="shrink-0" onClick={() => setIsAdding(true)}>
          Make a key
        </Button>
      </div>
      {keys.length > 0 && (
        <Table head={['Key', 'For', 'Devices', 'Status', 'Made', 'Note', '']}>
          {keys.map((key) => (
            <tr key={key.id}>
              <td className="whitespace-nowrap font-mono">{key.keyDisplay}</td>
              <td className="whitespace-nowrap">
                {key.durationDays} days {key.type === 'ACTIVATION' ? 'paid' : 'trial'}
              </td>
              <td className="whitespace-nowrap">Up to {key.maxDevices}</td>
              <td>
                <Badge tone={key.status === 'ACTIVE' ? 'good' : 'neutral'}>
                  {key.status === 'ACTIVE' ? 'Not used yet' : humanize(key.status)}
                </Badge>
              </td>
              <td className="whitespace-nowrap">{formatDate(key.createdAt)}</td>
              <td>{key.notes}</td>
              <td className="text-right">
                {key.status === 'ACTIVE' && (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={async () => {
                      const isSure = await confirm({
                        title: 'Cancel this key?',
                        text: 'The restaurant can no longer use it.',
                        action: 'Cancel key',
                      });
                      if (!isSure) return;
                      await run(async () => {
                        await api.post(`/admin/access-keys/${key.id}/revoke`);
                        await onSaved();
                      });
                    }}
                  >
                    Cancel
                  </Button>
                )}
              </td>
            </tr>
          ))}
        </Table>
      )}
      {isAdding && <AddKey url={url} onClose={() => setIsAdding(false)} onSaved={onSaved} />}
    </section>
  );
}

function QrCodes({ url }: { url: string }) {
  const { api } = useSession();
  const { confirm } = useFeedback();
  const { run, busy } = useAction();
  const source = useLoad<TableQr[]>(`${url}/tables`);
  const isAnyOn = source.data?.some(({ qrEnabled }) => qrEnabled) ?? false;
  const change = (enabled: boolean, tableIds?: string[]) =>
    run(async () => {
      await api.put(`${url}/tables/qr-enabled`, { enabled, tableIds });
      await source.reload();
    }, enabled ? 'QR on' : 'QR off');
  const turnAllOff = async () => {
    const isSure = await confirm({
      title: 'Turn off every QR code?',
      text: 'Guests of this restaurant cannot open the menu or order until the codes are turned on again.',
      action: 'Turn all off',
    });
    if (isSure) await change(false);
  };

  return (
    <section>
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <h2 className="font-heading text-lg font-semibold">QR codes</h2>
          <p className="text-sm text-[var(--color-soft-gray)]">
            The owner and staff can switch these too. To keep a restaurant off, turn off “Restaurant
            is on” above.
          </p>
        </div>
        {(source.data?.length ?? 0) > 0 && (
          <Button
            size="sm"
            variant="secondary"
            className="shrink-0"
            disabled={busy}
            onClick={() => void (isAnyOn ? turnAllOff() : change(true))}
          >
            {isAnyOn ? 'Turn all off' : 'Turn all on'}
          </Button>
        )}
      </div>
      <Loaded source={source}>
        {(tables) =>
          tables.length === 0 ? (
            <p className="text-sm text-[var(--color-soft-gray)]">No tables yet.</p>
          ) : (
            <Table head={['Table', 'QR code', '']}>
              {tables.map(({ tableId, tableName, isActive, qrEnabled, qr }) => (
                <tr key={tableId}>
                  <td>{tableName}</td>
                  <td>
                    {!qr ? (
                      <Badge tone="warn">None</Badge>
                    ) : !isActive ? (
                      <Badge tone="bad">Table closed</Badge>
                    ) : (
                      <Badge tone={qrEnabled ? 'good' : 'bad'}>{qrEnabled ? 'On' : 'Off'}</Badge>
                    )}
                  </td>
                  <td className="text-right">
                    {qr && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        aria-label={`Turn ${qrEnabled ? 'off' : 'on'} the QR code of ${tableName}`}
                        onClick={() => void change(!qrEnabled, [tableId])}
                      >
                        {qrEnabled ? 'Turn off' : 'Turn on'}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </Table>
          )
        }
      </Loaded>
    </section>
  );
}

function Devices({
  devices,
  url,
  onSaved,
}: {
  devices: Device[];
  url: string;
  onSaved: () => Promise<void>;
}) {
  const { api } = useSession();
  const { confirm } = useFeedback();
  const { run, busy } = useAction();
  return (
    <section>
      <h2 className="mb-3 font-heading text-lg font-semibold">Devices using the software</h2>
      {devices.length === 0 ? (
        <p className="text-sm text-[var(--color-soft-gray)]">
          None yet. A device appears here once a licence key is entered on it.
        </p>
      ) : (
        <Table head={['Device', 'Activated', 'Last opened', '']}>
          {devices.map(({ id, name, activatedAt, lastSeenAt }) => (
            <tr key={id}>
              <td>{name}</td>
              <td className="whitespace-nowrap">{formatDate(activatedAt)}</td>
              <td className="whitespace-nowrap">{formatDateTime(lastSeenAt)}</td>
              <td className="text-right">
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={async () => {
                    const isSure = await confirm({
                      title: `Remove ${name}?`,
                      text: 'QrioDine locks on that device at once. It needs a licence key to open again.',
                      action: 'Remove device',
                    });
                    if (!isSure) return;
                    await run(async () => {
                      await api.delete(`${url}/devices/${id}`);
                      await onSaved();
                    }, 'Device removed');
                  }}
                >
                  Remove
                </Button>
              </td>
            </tr>
          ))}
        </Table>
      )}
    </section>
  );
}

function AddKey({
  url,
  onClose,
  onSaved,
}: {
  url: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { api } = useSession();
  const [form, setForm] = useState({ type: 'ACTIVATION', durationDays: '30', maxDevices: '5', notes: '' });
  const [key, setKey] = useState<string | null>(null);
  return (
    <Modal title="Make a licence key" onClose={onClose}>
      {key ? (
        <>
          <SecretOnce label="Licence key" value={key} />
          <Button className="mt-5 w-full" onClick={onClose}>
            Done
          </Button>
        </>
      ) : (
        <Form
          submitLabel="Make key"
          onCancel={onClose}
          onSubmit={async () => {
            const made = await api.post<{ key: string }>(`${url}/access-keys`, {
              ...form,
              durationDays: Number(form.durationDays),
              maxDevices: Number(form.maxDevices),
            });
            setKey(made.key);
            await onSaved();
          }}
        >
          <div className="flex gap-4">
            <SelectField
              label="Gives"
              value={form.type}
              onChange={(event) => setForm({ ...form, type: event.target.value })}
              options={[
                { value: 'ACTIVATION', label: 'Paid time' },
                { value: 'TRIAL', label: 'More trial time' },
              ]}
            />
            <TextField
              label="Days"
              type="number"
              min={1}
              max={3660}
              required
              value={form.durationDays}
              onChange={(event) => setForm({ ...form, durationDays: event.target.value })}
            />
          </div>
          <TextField
            label="Devices"
            type="number"
            min={1}
            max={500}
            required
            hint="How many computers and phones the restaurant may use in all."
            value={form.maxDevices}
            onChange={(event) => setForm({ ...form, maxDevices: event.target.value })}
          />
          <TextField
            label="Note for yourself (optional)"
            placeholder="How and when they paid"
            maxLength={300}
            value={form.notes}
            onChange={(event) => setForm({ ...form, notes: event.target.value })}
          />
        </Form>
      )}
    </Modal>
  );
}
