'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button } from '@qriodine/ui';
import {
  Badge,
  Empty,
  Form,
  Loaded,
  Modal,
  Notice,
  Page,
  TextField,
  Toggle,
  useAction,
  useFeedback,
  useLoad,
  useSession,
} from '@qriodine/ui/portal';
import { useRestaurant } from '@/components/RestaurantApp';
import { QrImage } from '@/components/QrImage';
import { isLocalAddress } from '@/lib/qr';
import { ME, TableRow } from '@/lib/types';

export default function TablesPage() {
  const { api, isOwner } = useSession();
  const { confirm } = useFeedback();
  const { run, busy } = useAction();
  const { restaurant } = useRestaurant();
  const source = useLoad<TableRow[]>(`${ME}/tables`);
  const [adding, setAdding] = useState(false);
  const [openedId, setOpenedId] = useState<string | null>(null);
  const limit = restaurant.subscription?.plan.maxTables;
  const tables = source.data ?? [];
  const opened = tables.find(({ tableId }) => tableId === openedId);
  const isAnyOn = tables.some(({ qrEnabled }) => qrEnabled);

  const switchAll = async () => {
    if (
      isAnyOn &&
      !(await confirm({
        title: 'Turn off every QR code?',
        text: 'Guests cannot open the menu or order from any table until you turn the codes on again. Staff can still take orders.',
        action: 'Turn all off',
      }))
    )
      return;
    await run(async () => {
      await api.put(`${ME}/tables/qr-enabled`, { enabled: !isAnyOn });
      await source.reload();
    }, isAnyOn ? 'All QR codes are off' : 'All QR codes are on');
  };

  return (
    <Page
      title="Tables & QR codes"
      intro={
        source.data && limit ? `${tables.length} of ${limit} tables on your plan.` : undefined
      }
      actions={
        <>
          {tables.length > 0 && (
            <Button asChild variant="secondary" size="sm">
              <Link href="/tables/print">Print QR codes</Link>
            </Button>
          )}
          {tables.length > 0 && (
            <Button variant="secondary" size="sm" disabled={busy} onClick={() => void switchAll()}>
              {isAnyOn ? 'Turn off all QR codes' : 'Turn on all QR codes'}
            </Button>
          )}
          {isOwner && (
            <Button size="sm" onClick={() => setAdding(true)}>
              Add tables
            </Button>
          )}
        </>
      }
    >
      {tables.some(({ qr }) => qr && isLocalAddress(qr.url)) && (
        <Notice>
          These QR codes open only on this computer, because QrioDine is not on the internet yet. Do
          not print them for guests until it is.
        </Notice>
      )}
      <Loaded source={source}>
        {(list) =>
          list.length === 0 ? (
            <Empty title="No tables yet">Add your tables and each one gets its own QR code.</Empty>
          ) : (
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {list.map((table) => (
                <li key={table.tableId}>
                  <button
                    type="button"
                    onClick={() => setOpenedId(table.tableId)}
                    className="flex h-full w-full flex-col items-start gap-2 rounded-2xl bg-[var(--color-deep-navy)] p-4 text-left transition hover:brightness-125 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-qrio-teal)]"
                  >
                    <span className="w-full truncate font-heading text-lg font-semibold">
                      {table.tableName}
                    </span>
                    <span className="text-sm text-[var(--color-soft-gray)]">
                      {table.capacity ? `${table.capacity} seats` : 'Seats not set'}
                    </span>
                    {!table.isActive ? (
                      <Badge tone="bad">Closed</Badge>
                    ) : table.qr && !table.qrEnabled ? (
                      <Badge tone="bad">QR off</Badge>
                    ) : table.qr ? (
                      <Badge tone="good">QR ready</Badge>
                    ) : (
                      <Badge tone="warn">No QR</Badge>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )
        }
      </Loaded>
      {adding && (
        <AddTables
          existing={tables.map(({ tableName }) => tableName)}
          onClose={() => setAdding(false)}
          onSaved={source.reload}
        />
      )}
      {opened && (
        <TableDialog table={opened} onClose={() => setOpenedId(null)} onSaved={source.reload} />
      )}
    </Page>
  );
}

/** Carries on numbering after "Table 12", so adding more never clashes with what is there. */
function nextNames(existing: string[], prefix: string, count: number): string[] {
  const label = prefix.trim();
  const used = existing
    .filter((name) => name.toLowerCase().startsWith(`${label.toLowerCase()} `))
    .map((name) => Number(name.slice(label.length + 1)))
    .filter(Number.isInteger);
  const first = Math.max(0, ...used) + 1;
  return Array.from({ length: count }, (_, index) => `${label} ${first + index}`);
}

function AddTables({
  existing,
  onClose,
  onSaved,
}: {
  existing: string[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { api } = useSession();
  const { toast } = useFeedback();
  const [prefix, setPrefix] = useState('Table');
  const [count, setCount] = useState('1');
  const [capacity, setCapacity] = useState('');
  const names = nextNames(existing, prefix, Math.min(100, Math.max(0, Math.floor(Number(count)) || 0)));

  return (
    <Modal title="Add tables" onClose={onClose}>
      <Form
        submitLabel={names.length === 1 ? 'Add table' : `Add ${names.length} tables`}
        onCancel={onClose}
        onSubmit={async () => {
          await api.post(`${ME}/tables`, {
            names,
            ...(capacity ? { capacity: Number(capacity) } : {}),
          });
          await onSaved();
          toast(names.length === 1 ? 'Table added' : `${names.length} tables added`);
          onClose();
        }}
      >
        <TextField
          label="Name"
          required
          maxLength={45}
          value={prefix}
          onChange={(event) => setPrefix(event.target.value)}
          hint="A number is added by itself. Use names like Patio or Rooftop for other areas."
        />
        <div className="flex gap-4">
          <TextField
            label="How many"
            type="number"
            min={1}
            max={100}
            required
            value={count}
            onChange={(event) => setCount(event.target.value)}
          />
          <TextField
            label="Seats at each"
            type="number"
            min={1}
            max={100}
            placeholder="Optional"
            value={capacity}
            onChange={(event) => setCapacity(event.target.value)}
          />
        </div>
        {names.length > 0 && (
          <p className="text-sm text-[var(--color-soft-gray)]">
            {names.length === 1 ? names[0] : `${names[0]} to ${names.at(-1)}`}
          </p>
        )}
      </Form>
    </Modal>
  );
}

function TableDialog({
  table,
  onClose,
  onSaved,
}: {
  table: TableRow;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { api, isOwner } = useSession();
  const { confirm, toast } = useFeedback();
  const { run, busy } = useAction();
  const [name, setName] = useState(table.tableName);
  const [capacity, setCapacity] = useState(String(table.capacity ?? ''));
  const url = `${ME}/tables/${table.tableId}`;

  const change = async (
    question: { title: string; text: string; action: string },
    act: () => Promise<unknown>,
    done: string,
  ) => {
    if (!(await confirm(question))) return false;
    return run(async () => {
      await act();
      await onSaved();
    }, done);
  };
  const download = (format: 'png' | 'svg') =>
    run(async () => {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(await api.blob(`${url}/qr-download?format=${format}`));
      link.download = `${table.tableName} QR.${format}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    });

  return (
    <Modal title={table.tableName} onClose={onClose}>
      {table.isActive && (
        <Button asChild className="mb-6 w-full">
          <Link href={`/take-order?table=${table.tableId}`}>Take order for this table</Link>
        </Button>
      )}
      {table.qr && (
        <div className="mb-6">
          <Toggle
            label="QR code is on"
            hint="When off, guests who scan it are asked to call staff. Staff can still take orders."
            checked={table.qrEnabled}
            disabled={busy}
            onChange={(enabled) =>
              void run(async () => {
                await api.put(`${ME}/tables/qr-enabled`, { enabled, tableIds: [table.tableId] });
                await onSaved();
              }, enabled ? 'QR code is on' : 'QR code is off')
            }
          />
        </div>
      )}
      {table.qr ? (
        <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
          <QrImage
            tableId={table.tableId}
            version={table.qr.token}
            label={`QR code for ${table.tableName}`}
            className="w-44 shrink-0 rounded-xl"
          />
          <div className="w-full min-w-0 space-y-3">
            <a
              href={table.qr.url}
              target="_blank"
              rel="noreferrer"
              className="block break-all text-sm text-[var(--color-aqua-teal)] hover:underline"
            >
              Open this table’s menu
            </a>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => void download('png')}>
                Download PNG
              </Button>
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => void download('svg')}>
                Download SVG
              </Button>
            </div>
            {isOwner && (
              <Button
                size="sm"
                variant="ghost"
                className="!px-0 text-[var(--color-soft-gray)]"
                disabled={busy}
                onClick={() =>
                  void change(
                    {
                      title: 'Make a new QR code?',
                      text: 'The printed QR code on this table stops working at once. You will need to print the new one.',
                      action: 'Make new code',
                    },
                    () => api.post(`${url}/regenerate-qr`),
                    'New QR code ready',
                  )
                }
              >
                Replace this QR code
              </Button>
            )}
          </div>
        </div>
      ) : (
        isOwner && (
          <Button
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await api.post(`${url}/regenerate-qr`);
                await onSaved();
              }, 'QR code ready')
            }
          >
            Make a QR code
          </Button>
        )
      )}

      {isOwner && (
        <div className="mt-6 space-y-5 border-t border-white/10 pt-5">
          <Toggle
            label="Table is in use"
            hint="When off, nobody can order for this table, not even staff."
            checked={table.isActive}
            disabled={busy}
            onChange={(isActive) =>
              void run(async () => {
                await api.patch(url, { isActive });
                await onSaved();
              })
            }
          />
          <Form
            submitLabel="Save"
            onSubmit={async () => {
              await api.patch(url, { name, capacity: capacity ? Number(capacity) : null });
              await onSaved();
              toast('Table saved');
              onClose();
            }}
          >
            <div className="flex gap-4">
              <TextField
                label="Name"
                required
                maxLength={50}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
              <TextField
                label="Seats"
                type="number"
                min={1}
                max={100}
                value={capacity}
                onChange={(event) => setCapacity(event.target.value)}
              />
            </div>
          </Form>
          <Button
            size="sm"
            variant="ghost"
            className="!px-0 text-[#FF9B9B]"
            disabled={busy}
            onClick={async () => {
              const isDeleted = await change(
                {
                  title: `Delete ${table.tableName}?`,
                  text: 'Its QR code stops working. Past orders from this table are kept.',
                  action: 'Delete table',
                },
                () => api.delete(url),
                'Table deleted',
              );
              if (isDeleted) onClose();
            }}
          >
            Delete table
          </Button>
        </div>
      )}
    </Modal>
  );
}
