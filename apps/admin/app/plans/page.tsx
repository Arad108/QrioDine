'use client';

import { useState } from 'react';
import { Button } from '@qriodine/ui';
import {
  Badge,
  Empty,
  Form,
  formatMoney,
  formatNumber,
  Loaded,
  Modal,
  Notice,
  Page,
  Table,
  TextField,
  Toggle,
  useFeedback,
  useLoad,
  useSession,
} from '@qriodine/ui/portal';
import type { Plan } from '@/lib/types';

const FEATURES = [
  ['couponsEnabled', 'Offers'],
  ['loyaltyEnabled', 'Points and rewards'],
  ['onlinePaymentEnabled', 'Online payment'],
] as const;

export default function PlansPage() {
  const source = useLoad<Plan[]>('/admin/plans');
  const [editing, setEditing] = useState<Plan | 'new' | null>(null);
  return (
    <Page
      title="Plans"
      intro="What restaurants can buy, and how much each plan allows."
      actions={
        <Button size="sm" onClick={() => setEditing('new')}>
          Add plan
        </Button>
      }
    >
      <Loaded source={source}>
        {(plans) =>
          plans.length === 0 ? (
            <Empty title="No plans yet">You need one before you can add a restaurant.</Empty>
          ) : (
            <Table head={['Plan', 'Per month', 'Trial', 'Tables', 'Dishes', 'Staff', 'Includes', 'Used by', '']}>
              {plans.map((plan) => (
                <tr key={plan.id}>
                  <td className="whitespace-nowrap font-medium">
                    {plan.name} {!plan.isActive && <Badge>Not offered</Badge>}
                  </td>
                  <td className="whitespace-nowrap tabular-nums">{formatMoney(plan.monthlyPrice)}</td>
                  <td className="whitespace-nowrap">{plan.trialDays} days</td>
                  <td className="tabular-nums">{formatNumber(plan.maxTables)}</td>
                  <td className="tabular-nums">{formatNumber(plan.maxMenuItems)}</td>
                  <td className="tabular-nums">{formatNumber(plan.maxStaffAccounts)}</td>
                  <td>
                    {FEATURES.filter(([name]) => plan[name])
                      .map(([, label]) => label)
                      .join(', ') || 'Ordering only'}
                  </td>
                  <td className="tabular-nums">{plan._count.subscriptions}</td>
                  <td className="text-right">
                    <Button size="sm" variant="ghost" onClick={() => setEditing(plan)}>
                      Edit
                    </Button>
                  </td>
                </tr>
              ))}
            </Table>
          )
        }
      </Loaded>
      {editing && (
        <PlanForm
          plan={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={source.reload}
        />
      )}
    </Page>
  );
}

const LIMITS = [
  ['trialDays', 'Trial days', 0, 365],
  ['maxTables', 'Tables', 1, 10_000],
  ['maxMenuItems', 'Dishes', 1, 100_000],
  ['maxStaffAccounts', 'Staff accounts', 0, 10_000],
] as const;

function PlanForm({
  plan,
  onClose,
  onSaved,
}: {
  plan: Plan | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { api } = useSession();
  const { toast } = useFeedback();
  const [form, setForm] = useState({
    name: plan?.name ?? '',
    description: plan?.description ?? '',
    monthlyPrice: plan ? String(Number(plan.monthlyPrice)) : '',
    trialDays: String(plan?.trialDays ?? 14),
    maxTables: String(plan?.maxTables ?? 20),
    maxMenuItems: String(plan?.maxMenuItems ?? 200),
    maxStaffAccounts: String(plan?.maxStaffAccounts ?? 5),
    couponsEnabled: plan?.couponsEnabled ?? true,
    loyaltyEnabled: plan?.loyaltyEnabled ?? true,
    onlinePaymentEnabled: plan?.onlinePaymentEnabled ?? true,
    isActive: plan?.isActive ?? true,
  });
  return (
    <Modal title={plan ? 'Edit plan' : 'Add plan'} onClose={onClose}>
      {plan && plan._count.subscriptions > 0 && (
        <Notice>Changes apply at once to the {plan._count.subscriptions} restaurants on this plan.</Notice>
      )}
      <Form
        submitLabel="Save plan"
        onCancel={onClose}
        onSubmit={async () => {
          const body = {
            ...form,
            trialDays: Number(form.trialDays),
            maxTables: Number(form.maxTables),
            maxMenuItems: Number(form.maxMenuItems),
            maxStaffAccounts: Number(form.maxStaffAccounts),
          };
          if (plan) await api.put(`/admin/plans/${plan.id}`, body);
          else await api.post('/admin/plans', body);
          await onSaved();
          toast('Plan saved');
          onClose();
        }}
      >
        <div className="flex gap-4">
          <TextField
            label="Name"
            required
            maxLength={100}
            value={form.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
          />
          <TextField
            label="Price per month (₹)"
            required
            inputMode="decimal"
            value={form.monthlyPrice}
            onChange={(event) => setForm({ ...form, monthlyPrice: event.target.value })}
          />
        </div>
        <TextField
          label="Description (optional)"
          maxLength={500}
          value={form.description}
          onChange={(event) => setForm({ ...form, description: event.target.value })}
        />
        <div className="grid grid-cols-2 gap-4">
          {LIMITS.map(([name, label, min, max]) => (
            <TextField
              key={name}
              label={label}
              type="number"
              min={min}
              max={max}
              required
              value={form[name]}
              onChange={(event) => setForm({ ...form, [name]: event.target.value })}
            />
          ))}
        </div>
        <div className="space-y-4 pt-2">
          {FEATURES.map(([name, label]) => (
            <Toggle
              key={name}
              label={label}
              checked={form[name]}
              onChange={(value) => setForm({ ...form, [name]: value })}
            />
          ))}
          <Toggle
            label="Offer this plan to new restaurants"
            checked={form.isActive}
            onChange={(isActive) => setForm({ ...form, isActive })}
          />
        </div>
      </Form>
    </Modal>
  );
}
