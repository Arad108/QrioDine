'use client';

import { useState } from 'react';
import {
  Card,
  Empty,
  formatMoney,
  formatNumber,
  humanize,
  Loaded,
  Page,
  SelectField,
  Stat,
  Table,
  TextField,
  useLoad,
} from '@qriodine/ui/portal';
import { Bar, BarChart } from '@/components/BarChart';
import { useRestaurant } from '@/components/RestaurantApp';
import { ME } from '@/lib/types';

interface Report {
  currency: string;
  totals: {
    orders: number;
    sales: string;
    averageOrder: string;
    collected: string;
    cancelled: number;
    rating: number | null;
    ratings: number;
  };
  days: { day: string; orders: number; sales: string }[];
  hours: { hour: number; orders: number }[];
  topItems: { name: string; quantity: number; sales: string }[];
  payments: { method: string; count: number; amount: string }[];
}

const PERIODS = [
  { value: '1', label: 'Today' },
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
  { value: 'own', label: 'Choose dates' },
];
/** With more days than this, bars get too thin to read and months are clearer. */
const MOST_DAYS = 62;

const moveDay = (day: string, by: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + by * 86_400_000).toISOString().slice(0, 10);

const dayName = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-IN', { ...options, timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));

export default function ReportsPage() {
  const { restaurant } = useRestaurant();
  // "Today" is the restaurant's today, wherever the owner is reading this.
  const [today] = useState(() =>
    new Intl.DateTimeFormat('en-CA', { timeZone: restaurant.timezone }).format(new Date()),
  );
  const [period, setPeriod] = useState('7');
  const [own, setOwn] = useState({ from: moveDay(today, -6), to: today });
  const { from, to } =
    period === 'own' ? own : { from: moveDay(today, 1 - Number(period)), to: today };
  const source = useLoad<Report>(from && to && from <= to ? `${ME}/reports?from=${from}&to=${to}` : null);

  return (
    <Page title="Reports" intro="Cancelled and rejected orders are not counted in sales.">
      <div className="mb-6 flex max-w-xl flex-wrap gap-4">
        <SelectField
          label="Period"
          value={period}
          onChange={(event) => setPeriod(event.target.value)}
          options={PERIODS}
        />
        {period === 'own' && (
          <>
            <TextField
              label="From"
              type="date"
              max={own.to}
              value={own.from}
              onChange={(event) => setOwn({ ...own, from: event.target.value })}
            />
            <TextField
              label="To"
              type="date"
              min={own.from}
              max={today}
              value={own.to}
              onChange={(event) => setOwn({ ...own, to: event.target.value })}
            />
          </>
        )}
      </div>
      <Loaded source={source}>{(report) => <ReportView report={report} />}</Loaded>
    </Page>
  );
}

function ReportView({ report }: { report: Report }) {
  const { totals, currency } = report;
  const money = (value: string | number) => formatMoney(value, currency);
  const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });
  if (totals.orders === 0 && totals.cancelled === 0) {
    return <Empty title="No orders in this period" />;
  }
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Sales" value={money(totals.sales)} note={`${money(totals.collected)} paid so far`} />
        <Stat
          label="Orders"
          value={formatNumber(totals.orders)}
          note={totals.cancelled ? `${totals.cancelled} more cancelled` : undefined}
        />
        <Stat label="Average order" value={money(totals.averageOrder)} />
        <Stat
          label="Guest rating"
          value={totals.rating ? `${totals.rating.toFixed(1)} of 5` : 'None yet'}
          note={totals.ratings ? `${totals.ratings} ${totals.ratings === 1 ? 'rating' : 'ratings'}` : undefined}
        />
      </div>
      {report.days.length > 1 && (
        <Card title={report.days.length > MOST_DAYS ? 'Sales by month' : 'Sales by day'}>
          <BarChart bars={salesBars(report.days)} format={money} axisFormat={(n) => compact.format(n)} />
        </Card>
      )}
      <Card title="Orders by time of day">
        <BarChart
          bars={hourBars(report.hours)}
          format={(count) => `${count} ${count === 1 ? 'order' : 'orders'}`}
          axisFormat={(count) => compact.format(count)}
        />
      </Card>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <section>
          <h2 className="mb-3 font-heading font-semibold">Most ordered dishes</h2>
          <Table head={['Dish', 'Sold', 'Sales']}>
            {report.topItems.map((item) => (
              <tr key={item.name}>
                <td>{item.name}</td>
                <td className="tabular-nums">{formatNumber(item.quantity)}</td>
                <td className="whitespace-nowrap tabular-nums">{money(item.sales)}</td>
              </tr>
            ))}
          </Table>
        </section>
        <section>
          <h2 className="mb-3 font-heading font-semibold">How guests paid</h2>
          {report.payments.length === 0 ? (
            <p className="text-sm text-[var(--color-soft-gray)]">No payments yet.</p>
          ) : (
            <Table head={['Method', 'Orders', 'Amount']}>
              {report.payments.map(({ method, count, amount }) => (
                <tr key={method}>
                  <td>
                    {{ razorpay: 'Online', upi: 'UPI', counter: 'Card or other' }[method] ??
                      humanize(method)}
                  </td>
                  <td className="tabular-nums">{formatNumber(count)}</td>
                  <td className="whitespace-nowrap tabular-nums">{money(amount)}</td>
                </tr>
              ))}
            </Table>
          )}
        </section>
      </div>
      <details className="rounded-2xl bg-[var(--color-deep-navy)] p-5">
        <summary className="cursor-pointer text-sm font-medium">See every day as a table</summary>
        <div className="mt-4">
          <Table head={['Day', 'Orders', 'Sales']}>
            {report.days.map(({ day, orders, sales }) => (
              <tr key={day}>
                <td>{dayName(day, { dateStyle: 'medium' })}</td>
                <td className="tabular-nums">{orders}</td>
                <td className="tabular-nums">{money(sales)}</td>
              </tr>
            ))}
          </Table>
        </div>
      </details>
    </div>
  );
}

function salesBars(days: Report['days']): Bar[] {
  if (days.length <= MOST_DAYS) {
    return days.map(({ day, sales }) => ({
      key: day,
      label: dayName(day, { day: 'numeric', month: 'short' }),
      title: dayName(day, { weekday: 'long', day: 'numeric', month: 'long' }),
      value: Number(sales),
    }));
  }
  const months = new Map<string, number>();
  for (const { day, sales } of days) {
    const month = day.slice(0, 7);
    months.set(month, (months.get(month) ?? 0) + Number(sales));
  }
  return [...months].map(([month, value]) => ({
    key: month,
    label: dayName(`${month}-01`, { month: 'short' }),
    title: dayName(`${month}-01`, { month: 'long', year: 'numeric' }),
    value,
  }));
}

function hourBars(hours: Report['hours']): Bar[] {
  const counts = new Map(hours.map(({ hour, orders }) => [hour, orders]));
  const name = (hour: number) => `${hour % 12 || 12} ${hour % 24 < 12 ? 'am' : 'pm'}`;
  return Array.from({ length: 24 }, (_, hour) => ({
    key: String(hour),
    label: name(hour),
    title: `${name(hour)} to ${name(hour + 1)}`,
    value: counts.get(hour) ?? 0,
  }));
}
