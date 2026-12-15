'use client';

import { useDeferredValue, useState } from 'react';
import { Button } from '@qriodine/ui';
import {
  Badge,
  Empty,
  formatDateTime,
  formatMoney,
  formatNumber,
  Loaded,
  Page,
  SelectField,
  Table,
  TextField,
  useLoad,
} from '@qriodine/ui/portal';
import { OrderDialog, PaymentBadge, STATUS } from '@/components/orders';
import { useRestaurant } from '@/components/RestaurantApp';
import { ME, Order } from '@/lib/types';

export default function HistoryPage() {
  const { restaurant } = useRestaurant();
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [opened, setOpened] = useState<Order | null>(null);

  const query = new URLSearchParams({ page: String(page) });
  if (status) query.set('status', status);
  if (search.trim()) query.set('search', search.trim());
  const source = useLoad<{ orders: Order[]; total: number; pageSize: number }>(
    useDeferredValue(`${ME}/orders?${query}`),
  );

  return (
    <Page title="Order history">
      <div className="mb-5 flex flex-col gap-4 sm:max-w-xl sm:flex-row">
        <TextField
          label="Order number"
          placeholder="ORD-…"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
        />
        <SelectField
          label="Status"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
          options={[
            { value: '', label: 'All' },
            ...Object.entries(STATUS).map(([value, { label }]) => ({ value, label })),
          ]}
        />
      </div>
      <Loaded source={source}>
        {({ orders, total, pageSize }) =>
          orders.length === 0 ? (
            <Empty title="No orders found" />
          ) : (
            <>
              <Table head={['Order', 'Table', 'Placed', 'Status', 'Payment', 'Total']}>
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td>
                      <button
                        type="button"
                        onClick={() => setOpened(order)}
                        className="whitespace-nowrap font-medium text-[var(--color-aqua-teal)] hover:underline"
                      >
                        {order.orderNumber}
                      </button>
                    </td>
                    <td className="whitespace-nowrap">{order.tableName}</td>
                    <td className="whitespace-nowrap">{formatDateTime(order.placedAt)}</td>
                    <td>
                      <Badge tone={STATUS[order.status].tone}>{STATUS[order.status].label}</Badge>
                    </td>
                    <td>
                      <PaymentBadge order={order} />
                    </td>
                    <td className="whitespace-nowrap tabular-nums">
                      {formatMoney(order.total, restaurant.currency)}
                    </td>
                  </tr>
                ))}
              </Table>
              <div className="mt-4 flex items-center justify-between gap-3 text-sm text-[var(--color-soft-gray)]">
                <span>{formatNumber(total)} {total === 1 ? 'order' : 'orders'}</span>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={page === 1}
                    onClick={() => setPage(page - 1)}
                  >
                    Newer
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={page * pageSize >= total}
                    onClick={() => setPage(page + 1)}
                  >
                    Older
                  </Button>
                </div>
              </div>
            </>
          )
        }
      </Loaded>
      {opened && (
        <OrderDialog
          order={opened}
          onClose={() => setOpened(null)}
          onChange={() => void source.reload()}
        />
      )}
    </Page>
  );
}
