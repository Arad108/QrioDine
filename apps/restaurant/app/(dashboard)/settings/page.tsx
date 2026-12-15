'use client';

import { useState } from 'react';
import { Button } from '@qriodine/ui';
import {
  Badge,
  Card,
  ChangePasswordForm,
  Form,
  formatDate,
  humanize,
  Page,
  TextareaField,
  TextField,
  Toggle,
  useAction,
  useFeedback,
  useSession,
} from '@qriodine/ui/portal';
import { useRestaurant } from '@/components/RestaurantApp';
import { ME, Settings } from '@/lib/types';

export default function SettingsPage() {
  const { isOwner } = useSession();
  return (
    <Page title="Settings">
      <div className="grid items-start gap-5 lg:grid-cols-2">
        {isOwner && (
          <>
            <Ordering />
            <Profile />
            <Tax />
            <OnlinePayment />
            <PlanCard />
          </>
        )}
        <Card title="Your password">
          <ChangePasswordForm />
        </Card>
      </div>
    </Page>
  );
}

function useSaveSettings() {
  const { api } = useSession();
  const { reload } = useRestaurant();
  return async (change: Partial<Settings> & { razorpayKeySecret?: string }) => {
    await api.patch(`${ME}/settings`, change);
    await reload();
  };
}

const SWITCHES: { name: keyof Settings; label: string; hint: string }[] = [
  {
    name: 'allowGuestOrdering',
    label: 'Take orders from tables',
    hint: 'When off, guests can only read the menu.',
  },
  {
    name: 'autoAcceptOrders',
    label: 'Accept orders by itself',
    hint: 'New orders go straight to the kitchen.',
  },
  {
    name: 'requirePhoneForOrder',
    label: 'Phone number is required',
    hint: 'Guests must give a number before they can order.',
  },
  {
    name: 'showUnavailableItems',
    label: 'Show sold-out dishes',
    hint: 'They stay on the menu, marked as sold out.',
  },
  { name: 'showItemImages', label: 'Show dish photos', hint: 'On the guest menu.' },
];

function Ordering() {
  const { restaurant } = useRestaurant();
  const save = useSaveSettings();
  const { run, busy } = useAction();
  const { toast } = useFeedback();
  const [minutes, setMinutes] = useState(
    String(restaurant.settings?.orderPreparationTimeMinutes ?? 20),
  );
  return (
    <Card title="Ordering">
      <div className="space-y-5">
        {SWITCHES.map(({ name, label, hint }) => (
          <Toggle
            key={name}
            label={label}
            hint={hint}
            disabled={busy}
            checked={Boolean(restaurant.settings?.[name])}
            onChange={(value) => void run(() => save({ [name]: value }))}
          />
        ))}
        <Form
          submitLabel="Save time"
          onSubmit={async () => {
            await save({ orderPreparationTimeMinutes: Number(minutes) });
            toast('Saved');
          }}
        >
          <TextField
            label="Usual cooking time in minutes"
            type="number"
            min={1}
            max={240}
            required
            hint="Guests see this, and orders past it are marked late."
            value={minutes}
            onChange={(event) => setMinutes(event.target.value)}
          />
        </Form>
      </div>
    </Card>
  );
}

const PROFILE = [
  ['phone', 'Phone', 20],
  ['email', 'Email', 255],
  ['address', 'Address', 500],
  ['city', 'City', 100],
  ['state', 'State', 100],
  ['pincode', 'PIN code', 10],
] as const;

function Profile() {
  const { api } = useSession();
  const { restaurant, reload } = useRestaurant();
  const { toast } = useFeedback();
  const [form, setForm] = useState({
    name: restaurant.name,
    description: restaurant.description ?? '',
    phone: restaurant.phone ?? '',
    email: restaurant.email ?? '',
    address: restaurant.address ?? '',
    city: restaurant.city ?? '',
    state: restaurant.state ?? '',
    pincode: restaurant.pincode ?? '',
  });
  return (
    <Card title="Restaurant details">
      <Form
        submitLabel="Save details"
        onSubmit={async () => {
          await api.patch(ME, form);
          await reload();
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
        <TextareaField
          label="Short description"
          maxLength={1000}
          value={form.description}
          onChange={(event) => setForm({ ...form, description: event.target.value })}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          {PROFILE.map(([name, label, maxLength]) => (
            <TextField
              key={name}
              label={label}
              type={name === 'email' ? 'email' : 'text'}
              maxLength={maxLength}
              value={form[name]}
              onChange={(event) => setForm({ ...form, [name]: event.target.value })}
            />
          ))}
        </div>
      </Form>
    </Card>
  );
}

function Tax() {
  const { api } = useSession();
  const { restaurant, reload } = useRestaurant();
  const save = useSaveSettings();
  const { toast } = useFeedback();
  const [form, setForm] = useState({
    gstEnabled: restaurant.settings?.gstEnabled ?? false,
    gstPercentage: String(Number(restaurant.settings?.gstPercentage ?? 5)),
    gstNumber: restaurant.gstNumber ?? '',
  });
  return (
    <Card title="GST">
      <Form
        submitLabel="Save GST"
        onSubmit={async () => {
          const { gstNumber, ...settings } = form;
          await api.patch(ME, { gstNumber });
          await save(settings);
          await reload();
          toast('GST saved');
        }}
      >
        <Toggle
          label="Add GST to every bill"
          hint="Menu prices are then shown before tax."
          checked={form.gstEnabled}
          onChange={(gstEnabled) => setForm({ ...form, gstEnabled })}
        />
        <div className="flex gap-4">
          <div className="w-28">
            <TextField
              label="Rate %"
              required
              inputMode="decimal"
              value={form.gstPercentage}
              onChange={(event) => setForm({ ...form, gstPercentage: event.target.value })}
            />
          </div>
          <TextField
            label="GST number"
            maxLength={20}
            value={form.gstNumber}
            onChange={(event) => setForm({ ...form, gstNumber: event.target.value })}
          />
        </div>
      </Form>
    </Card>
  );
}

function OnlinePayment() {
  const { restaurant } = useRestaurant();
  const save = useSaveSettings();
  const { toast, confirm } = useFeedback();
  const { run, busy } = useAction();
  const { settings, subscription } = restaurant;
  const [keyId, setKeyId] = useState(settings?.razorpayKeyId ?? '');
  const [secret, setSecret] = useState('');
  const isOn = Boolean(settings?.razorpayKeyId && settings.hasRazorpaySecret);
  const isIncluded = subscription?.plan.onlinePaymentEnabled;

  return (
    <Card title="Online payment" actions={<Badge tone={isOn ? 'good' : 'neutral'}>{isOn ? 'On' : 'Off'}</Badge>}>
      {!isIncluded ? (
        <p className="text-sm text-[var(--color-soft-gray)]">
          Your plan does not include online payment. Guests pay you at the restaurant.
        </p>
      ) : (
        <>
          <p className="mb-4 text-sm text-[var(--color-soft-gray)]">
            Connect your own Razorpay account and the money goes straight to you. Find both keys in
            Razorpay under Account & Settings, API keys.
          </p>
          <Form
            submitLabel="Save keys"
            onSubmit={async () => {
              await save({
                razorpayKeyId: keyId.trim(),
                ...(secret ? { razorpayKeySecret: secret.trim() } : {}),
              });
              setSecret('');
              toast('Online payment is on');
            }}
          >
            <TextField
              label="Key ID"
              required
              placeholder="rzp_live_…"
              autoComplete="off"
              value={keyId}
              onChange={(event) => setKeyId(event.target.value)}
            />
            <TextField
              label="Key secret"
              type="password"
              autoComplete="new-password"
              required={!settings?.hasRazorpaySecret}
              placeholder={settings?.hasRazorpaySecret ? 'Saved. Type to replace it.' : undefined}
              value={secret}
              onChange={(event) => setSecret(event.target.value)}
            />
          </Form>
          {isOn && (
            <Button
              size="sm"
              variant="ghost"
              className="mt-2 !px-0"
              disabled={busy}
              onClick={async () => {
                const isSure = await confirm({
                  title: 'Turn off online payment?',
                  text: 'Your Razorpay keys are removed. You cannot refund past online payments from here until you add them again.',
                  action: 'Turn off',
                });
                if (isSure && (await run(() => save({ razorpayKeyId: null })))) setKeyId('');
              }}
            >
              Turn off online payment
            </Button>
          )}
        </>
      )}
    </Card>
  );
}

function PlanCard() {
  const { api } = useSession();
  const { restaurant, reload } = useRestaurant();
  const { toast } = useFeedback();
  const [key, setKey] = useState('');
  const { subscription } = restaurant;
  const isTrial = subscription?.status === 'TRIAL';
  const endsAt = isTrial ? subscription?.trialEndsAt : subscription?.currentPeriodEnd;
  return (
    <Card
      title="Your QrioDine licence"
      actions={
        subscription && (
          <Badge tone={['TRIAL', 'ACTIVE'].includes(subscription.status) ? 'good' : 'bad'}>
            {humanize(subscription.status)}
          </Badge>
        )
      }
    >
      {subscription ? (
        <dl className="mb-5 grid grid-cols-2 gap-y-2 text-sm [&_dt]:text-[var(--color-soft-gray)]">
          <dt>Plan</dt>
          <dd>{subscription.plan.name}</dd>
          <dt>{isTrial ? 'Trial ends' : 'Paid until'}</dt>
          <dd>{formatDate(endsAt)}</dd>
          <dt>Tables</dt>
          <dd>Up to {subscription.plan.maxTables}</dd>
          <dt>Dishes</dt>
          <dd>Up to {subscription.plan.maxMenuItems}</dd>
          <dt>Staff</dt>
          <dd>Up to {subscription.plan.maxStaffAccounts}</dd>
        </dl>
      ) : (
        <p className="mb-5 text-sm">No plan yet.</p>
      )}
      <Form
        submitLabel="Use key"
        onSubmit={async () => {
          await api.post(`${ME}/subscription/redeem-key`, { key });
          await reload();
          setKey('');
          toast('Licence key accepted');
        }}
      >
        <TextField
          label="New licence key"
          required
          hint="QrioDine gives you this when you start or renew."
          value={key}
          onChange={(event) => setKey(event.target.value)}
        />
      </Form>
    </Card>
  );
}
