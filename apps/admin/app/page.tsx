'use client';

import Link from 'next/link';
import {
  Badge,
  formatDate,
  formatMoney,
  formatNumber,
  Loaded,
  Page,
  Stat,
  Table,
  useLoad,
} from '@qriodine/ui/portal';
import { Overview, STATUS } from '@/lib/types';

export default function OverviewPage() {
  const source = useLoad<Overview>('/admin/overview');
  return (
    <Page title="Overview">
      <Loaded source={source}>
        {(data) => (
          <>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <Stat
                label="Restaurants"
                value={formatNumber(data.restaurants)}
                note={
                  data.active < data.restaurants
                    ? `${data.restaurants - data.active} switched off`
                    : undefined
                }
              />
              <Stat
                label="Paying"
                value={formatNumber(data.paying)}
                note={`${formatNumber(data.onTrial)} on trial`}
              />
              <Stat
                label="Monthly plan income"
                value={formatMoney(data.monthlyRevenue)}
                note="Plan prices of paying restaurants"
              />
              <Stat
                label="Guest orders, last 30 days"
                value={formatNumber(data.ordersLast30Days)}
                note={`${formatMoney(data.salesLast30Days)} in sales`}
              />
            </div>
            <section className="mt-8">
              <h2 className="font-heading text-lg font-semibold">Ended or ending within 14 days</h2>
              <p className="mb-4 mt-1 text-sm text-[var(--color-soft-gray)]">
                Nothing is switched off by itself. Extend or suspend each one yourself.
              </p>
              {data.endingSoon.length === 0 ? (
                <p className="text-sm">None right now.</p>
              ) : (
                <Table head={['Restaurant', 'Status', 'Ends']}>
                  {data.endingSoon.map(({ id, name, status, endsAt }) => (
                    <tr key={id}>
                      <td>
                        <Link
                          href={`/restaurants/${id}`}
                          className="font-medium text-[var(--color-aqua-teal)] hover:underline"
                        >
                          {name}
                        </Link>
                      </td>
                      <td>
                        <Badge tone={STATUS[status].tone}>{STATUS[status].label}</Badge>
                      </td>
                      <td className="whitespace-nowrap">
                        {formatDate(endsAt)} {Date.parse(endsAt) < Date.now() && '(ended)'}
                      </td>
                    </tr>
                  ))}
                </Table>
              )}
            </section>
          </>
        )}
      </Loaded>
    </Page>
  );
}
