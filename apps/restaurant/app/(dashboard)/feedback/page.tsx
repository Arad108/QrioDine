'use client';

import { Empty, formatDateTime, Loaded, Page, useLoad } from '@qriodine/ui/portal';
import { ME } from '@/lib/types';

interface Feedback {
  average: number | null;
  count: number;
  entries: {
    id: string;
    rating: number;
    comment: string | null;
    createdAt: string;
    order: { orderNumber: string; table: { name: string } };
  }[];
}

export default function FeedbackPage() {
  const source = useLoad<Feedback>(`${ME}/feedback`);
  const { average, count } = source.data ?? {};
  return (
    <Page
      title="Feedback"
      intro={average ? `${average.toFixed(1)} of 5 from ${count} ${count === 1 ? 'guest' : 'guests'}.` : undefined}
    >
      <Loaded source={source}>
        {({ entries }) =>
          entries.length === 0 ? (
            <Empty title="No feedback yet">Guests can rate an order once it is served.</Empty>
          ) : (
            <ul className="max-w-3xl divide-y divide-white/5 rounded-2xl bg-[var(--color-deep-navy)] px-5">
              {entries.map(({ id, rating, comment, createdAt, order }) => (
                <li key={id} className="py-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span aria-label={`${rating} of 5`} className="text-[var(--color-warm-gold)]">
                      {'★'.repeat(rating)}
                      <span className="text-white/20">{'★'.repeat(5 - rating)}</span>
                    </span>
                    <span className="text-xs text-[var(--color-soft-gray)]">
                      {order.table.name} · {order.orderNumber} · {formatDateTime(createdAt)}
                    </span>
                  </div>
                  {comment && <p className="mt-2 break-words text-sm">{comment}</p>}
                </li>
              ))}
            </ul>
          )
        }
      </Loaded>
    </Page>
  );
}
