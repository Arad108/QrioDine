'use client';

import { useState } from 'react';
import { Button } from '@qriodine/ui';
import { Empty, Loaded, Notice, Page, useLoad } from '@qriodine/ui/portal';
import { QrImage } from '@/components/QrImage';
import { useRestaurant } from '@/components/RestaurantApp';
import { isLocalAddress } from '@/lib/qr';
import { ME, TableRow } from '@/lib/types';

/** A sheet of table cards, four to an A4 page, ready to cut out. */
export default function PrintTablesPage() {
  const { restaurant } = useRestaurant();
  const source = useLoad<TableRow[]>(`${ME}/tables`);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [ready, setReady] = useState(0);
  const tables = (source.data ?? []).filter(({ qr, isActive }) => qr && isActive);
  const chosen = tables.filter(({ tableId }) => !skipped.includes(tableId));

  return (
    <Page
      title="Print QR codes"
      intro="Four cards to an A4 page. Untick the tables you do not need."
      actions={
        <Button disabled={chosen.length === 0 || ready < chosen.length} onClick={() => window.print()}>
          Print {chosen.length} {chosen.length === 1 ? 'card' : 'cards'}
        </Button>
      }
    >
      {tables.some(({ qr }) => isLocalAddress(qr!.url)) && (
        <Notice>
          These codes open only on this computer, because QrioDine is not on the internet yet. Use
          them for a test print only.
        </Notice>
      )}
      <Loaded source={source}>
        {() =>
          tables.length === 0 ? (
            <Empty title="No table has a QR code yet" />
          ) : (
            <>
              <fieldset className="mb-6 flex flex-wrap gap-x-5 gap-y-2 text-sm print:hidden">
                <legend className="sr-only">Tables to print</legend>
                {tables.map(({ tableId, tableName }) => (
                  <label key={tableId} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-[var(--color-qrio-teal)]"
                      checked={!skipped.includes(tableId)}
                      onChange={(event) => {
                        setReady(event.target.checked ? ready : ready - 1);
                        setSkipped(
                          event.target.checked
                            ? skipped.filter((id) => id !== tableId)
                            : [...skipped, tableId],
                        );
                      }}
                    />
                    {tableName}
                  </label>
                ))}
              </fieldset>
              <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 print:grid-cols-2 print:gap-0">
                {chosen.map(({ tableId, tableName, qr }) => (
                  <li
                    key={tableId}
                    className="flex break-inside-avoid flex-col items-center justify-between bg-white px-6 py-8 text-center text-[#081620] print:h-[138mm] print:outline-dashed print:outline-1 print:outline-[#c5ced1]"
                  >
                    <p className="font-heading text-xl font-semibold text-balance">{restaurant.name}</p>
                    <QrImage
                      tableId={tableId}
                      version={qr!.token}
                      label={`QR code for ${tableName}`}
                      className="my-4 w-56 print:w-[62mm]"
                      onReady={() => setReady((count) => count + 1)}
                    />
                    <div>
                      <p className="font-heading text-2xl font-bold">{tableName}</p>
                      <p className="mt-1 text-sm">Scan to see the menu and order</p>
                      <p className="mt-4 text-xs text-[#4c626b]">Powered by QrioDine</p>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )
        }
      </Loaded>
    </Page>
  );
}
