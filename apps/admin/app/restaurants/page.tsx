'use client';

import { useDeferredValue, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@qriodine/ui';
import {
  Badge,
  Credentials,
  CredentialsDialog,
  Empty,
  Form,
  formatDate,
  formatNumber,
  Loaded,
  Modal,
  Page,
  SelectField,
  Table,
  TextField,
  useLoad,
  useSession,
} from '@qriodine/ui/portal';
import { Plan, RestaurantRow, STATUS } from '@/lib/types';

export default function RestaurantsPage() {
  const [search, setSearch] = useState('');
  const text = useDeferredValue(search.trim());
  const source = useLoad<RestaurantRow[]>(
    `/admin/restaurants${text ? `?${new URLSearchParams({ search: text })}` : ''}`,
  );
  const [isAdding, setIsAdding] = useState(false);

  return (
    <Page
      title="Restaurants"
      actions={
        <Button size="sm" onClick={() => setIsAdding(true)}>
          Add restaurant
        </Button>
      }
    >
      <div className="mb-5 max-w-sm">
        <TextField
          label="Name or city"
          type="search"
          maxLength={100}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>
      <Loaded source={source}>
        {(list) =>
          list.length === 0 ? (
            <Empty title="No restaurants found" />
          ) : (
            <Table head={['Restaurant', 'Plan', 'Status', 'Ends', 'Tables', 'Dishes', 'Orders']}>
              {list.map((row) => (
                <tr key={row.id}>
                  <td>
                    <Link
                      href={`/restaurants/${row.id}`}
                      className="font-medium text-[var(--color-aqua-teal)] hover:underline"
                    >
                      {row.name}
                    </Link>
                    {row.city && (
                      <span className="block text-xs text-[var(--color-soft-gray)]">{row.city}</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap">{row.plan ?? '—'}</td>
                  <td>
                    {!row.isActive ? (
                      <Badge tone="bad">Switched off</Badge>
                    ) : row.status ? (
                      <Badge tone={STATUS[row.status].tone}>{STATUS[row.status].label}</Badge>
                    ) : (
                      <Badge tone="bad">No plan</Badge>
                    )}
                  </td>
                  <td className="whitespace-nowrap">{formatDate(row.endsAt)}</td>
                  <td className="tabular-nums">{formatNumber(row.tables)}</td>
                  <td className="tabular-nums">{formatNumber(row.dishes)}</td>
                  <td className="tabular-nums">{formatNumber(row.orders)}</td>
                </tr>
              ))}
            </Table>
          )
        }
      </Loaded>
      {isAdding && <AddRestaurant onClose={() => setIsAdding(false)} />}
    </Page>
  );
}

function AddRestaurant({ onClose }: { onClose: () => void }) {
  const { api } = useSession();
  const router = useRouter();
  const plans = useLoad<Plan[]>('/admin/plans');
  const open = plans.data?.filter(({ isActive }) => isActive) ?? [];
  const [form, setForm] = useState({
    name: '',
    city: '',
    planId: '',
    tableCount: '10',
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
  });
  const [made, setMade] = useState<{
    id: string;
    owner: Credentials;
    /** Null when the plan has no trial: then make a paid key first. */
    licenceKey: string | null;
  } | null>(null);
  const planId = form.planId || open[0]?.id || '';
  const field = (name: keyof typeof form) => ({
    value: form[name],
    onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
      setForm({ ...form, [name]: event.target.value }),
  });

  if (made) {
    return (
      <CredentialsDialog
        credentials={made.owner}
        licenceKey={made.licenceKey}
        onClose={() => router.push(`/restaurants/${made.id}`)}
      />
    );
  }
  return (
    <Modal title="Add restaurant" onClose={onClose}>
      <Loaded source={plans}>
        {() =>
          open.length === 0 ? (
            <p className="text-sm">
              First make a plan on the Plans page. Every restaurant needs one.
            </p>
          ) : (
            <Form
              submitLabel="Create restaurant"
              onCancel={onClose}
              onSubmit={async () => {
                const { name, city, tableCount, ...owner } = form;
                setMade(
                  await api.post('/admin/restaurants', {
                    name,
                    city,
                    planId,
                    tableCount: Number(tableCount),
                    owner: {
                      firstName: owner.firstName,
                      lastName: owner.lastName,
                      email: owner.email,
                      phone: owner.phone,
                    },
                  }),
                );
              }}
            >
              <TextField label="Restaurant name" required maxLength={255} {...field('name')} />
              <div className="flex gap-4">
                <TextField label="City" maxLength={100} {...field('city')} />
                <div className="w-28">
                  <TextField
                    label="Tables"
                    type="number"
                    min={0}
                    max={200}
                    required
                    {...field('tableCount')}
                  />
                </div>
              </div>
              <SelectField
                label="Plan"
                value={planId}
                onChange={(event) => setForm({ ...form, planId: event.target.value })}
                options={open.map(({ id, name, trialDays, maxTables }) => ({
                  value: id,
                  label: `${name} (${trialDays} day trial, up to ${maxTables} tables)`,
                }))}
              />
              <p className="border-t border-white/10 pt-4 text-sm font-medium">Owner</p>
              <div className="flex gap-4">
                <TextField label="First name" required maxLength={100} {...field('firstName')} />
                <TextField label="Last name" maxLength={100} {...field('lastName')} />
              </div>
              <TextField
                label="Email (used to sign in)"
                type="email"
                required
                maxLength={255}
                {...field('email')}
              />
              <TextField label="Phone" type="tel" maxLength={20} {...field('phone')} />
            </Form>
          )
        }
      </Loaded>
    </Modal>
  );
}
