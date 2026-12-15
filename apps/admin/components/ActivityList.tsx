'use client';

import Link from 'next/link';
import { Empty, formatDateTime, humanize, Loaded, Table, useLoad } from '@qriodine/ui/portal';
import type { Activity } from '@/lib/types';

/** What was changed, in short: "status: ACTIVE, reason: Paid by bank". */
function summarize(value: unknown): string {
  if (!value || typeof value !== 'object') return '';
  return Object.entries(value)
    .filter(([, entry]) => entry !== null && entry !== undefined)
    .map(([name, entry]) => `${name}: ${Array.isArray(entry) ? entry.join(', ') : String(entry)}`)
    .join(', ');
}

export function ActivityList({ restaurantId }: { restaurantId?: string }) {
  const source = useLoad<Activity[]>(
    `/admin/activity${restaurantId ? `?restaurantId=${restaurantId}` : ''}`,
  );
  return (
    <Loaded source={source}>
      {(entries) =>
        entries.length === 0 ? (
          <Empty title="Nothing yet" />
        ) : (
          <Table head={['When', 'What', ...(restaurantId ? [] : ['Restaurant']), 'Who', 'Details']}>
            {entries.map((entry) => (
              <tr key={entry.id}>
                <td className="whitespace-nowrap">{formatDateTime(entry.createdAt)}</td>
                <td className="whitespace-nowrap">{humanize(entry.action.replace('admin.', ''))}</td>
                {!restaurantId && (
                  <td>
                    {entry.restaurant && (
                      <Link
                        href={`/restaurants/${entry.restaurant.id}`}
                        className="text-[var(--color-aqua-teal)] hover:underline"
                      >
                        {entry.restaurant.name}
                      </Link>
                    )}
                  </td>
                )}
                <td>{entry.user?.email ?? '—'}</td>
                <td className="max-w-xs truncate text-[var(--color-soft-gray)]">
                  {summarize(entry.newValue)}
                </td>
              </tr>
            ))}
          </Table>
        )
      }
    </Loaded>
  );
}
