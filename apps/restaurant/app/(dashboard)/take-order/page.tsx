'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@qriodine/ui';
import { Badge, Empty, Loaded, Page, useFeedback, useLoad } from '@qriodine/ui/portal';
import { OrderPad } from '@/components/take-order/OrderPad';
import { useLiveOrders } from '@/lib/live-orders';
import { ME, OrderMenu, TableRow } from '@/lib/types';

export default function TakeOrderPage() {
  return (
    <Suspense>
      <TakeOrder />
    </Suspense>
  );
}

/** Staff order for guests who cannot, or would rather not, use the QR code. */
function TakeOrder() {
  const tableId = useSearchParams().get('table');
  const router = useRouter();
  const { toast } = useFeedback();
  const { orders, reload } = useLiveOrders();
  const tables = useLoad<TableRow[]>(`${ME}/tables`);
  const menu = useLoad<OrderMenu>(`${ME}/menu`);
  const open = tables.data?.filter(({ isActive }) => isActive);
  const table = open?.find((entry) => entry.tableId === tableId);

  if (!table) {
    return (
      <Page title="Take order" intro="Which table is it for?">
        <Loaded source={{ ...tables, data: open ?? null }}>
          {(list) =>
            list.length === 0 ? (
              <Empty title="No open tables">Add a table, or open one, under Tables &amp; QR.</Empty>
            ) : (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {list.map((entry) => {
                  const count = orders?.filter((order) => order.tableId === entry.tableId).length ?? 0;
                  return (
                    <li key={entry.tableId}>
                      <Link
                        href={`/take-order?table=${entry.tableId}`}
                        className="flex h-full min-h-20 flex-col items-start gap-2 rounded-2xl bg-[var(--color-deep-navy)] p-4 transition hover:brightness-125 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-qrio-teal)]"
                      >
                        <span className="w-full truncate font-heading text-lg font-semibold">
                          {entry.tableName}
                        </span>
                        {count > 0 && (
                          <Badge tone="teal">
                            {count} open {count === 1 ? 'order' : 'orders'}
                          </Badge>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )
          }
        </Loaded>
      </Page>
    );
  }

  return (
    <Page
      title={`Order for ${table.tableName}`}
      actions={
        <Button asChild size="sm" variant="secondary">
          <Link href="/take-order">Change table</Link>
        </Button>
      }
    >
      <Loaded source={menu}>
        {(data) => (
          <OrderPad
            key={table.tableId}
            tableId={table.tableId}
            tableName={table.tableName}
            menu={data}
            onMenuStale={menu.reload}
            onPlaced={(order) => {
              toast(`${order.orderNumber} sent to the kitchen`);
              void reload();
              router.push('/take-order');
            }}
          />
        )}
      </Loaded>
    </Page>
  );
}
