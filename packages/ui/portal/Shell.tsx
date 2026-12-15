'use client';

import * as React from 'react';
import { cn } from '@qriodine/utils';
import { LogoWordmark, Sheet, SheetContent, SheetTitle } from '../src';
import { useSession } from './session';

export interface NavItem {
  href: string;
  label: string;
  /** How many things are waiting there. */
  waiting?: number;
}

type LinkComponent = React.ComponentType<{
  href: string;
  className?: string;
  onClick?: () => void;
  'aria-current'?: 'page';
  children: React.ReactNode;
}>;

/** Menu on the left, page on the right. `Link` and `pathname` come from the app's router. */
export function Shell({
  nav,
  name,
  pathname,
  Link,
  children,
}: {
  nav: NavItem[];
  /** Whose dashboard this is. */
  name: string;
  pathname: string;
  Link: LinkComponent;
  children: React.ReactNode;
}) {
  const { user, signOut } = useSession();
  const [open, setOpen] = React.useState(false);
  const isCurrent = (href: string) =>
    href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);

  const menu = (
    <div className="flex h-full flex-col">
      <LogoWordmark />
      <p className="mt-6 truncate font-heading text-sm font-semibold" title={name}>
        {name}
      </p>
      <nav aria-label="Main" className="mt-3 flex-1 overflow-y-auto">
        <ul className="space-y-1">
          {nav.map(({ href, label, waiting }) => (
            <li key={href}>
              <Link
                href={href}
                aria-current={isCurrent(href) ? 'page' : undefined}
                onClick={() => setOpen(false)}
                className={cn(
                  'flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-qrio-teal)]',
                  isCurrent(href)
                    ? 'bg-[#00C2B8]/15 font-medium text-[var(--color-aqua-teal)]'
                    : 'text-[var(--color-soft-gray)] hover:bg-white/5 hover:text-[var(--color-white)]',
                )}
              >
                {label}
                {Boolean(waiting) && (
                  <span className="rounded-full bg-[var(--color-warm-gold)] px-2 text-xs font-semibold leading-5 text-[var(--color-midnight-navy)]">
                    {waiting}
                    <span className="sr-only"> new</span>
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="mt-4 border-t border-white/10 pt-4 text-sm">
        <p className="truncate text-[var(--color-soft-gray)]" title={user.email}>
          {user.email}
        </p>
        <button
          type="button"
          onClick={() => void signOut()}
          className="mt-2 py-1 font-medium hover:text-[var(--color-aqua-teal)]"
        >
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh lg:pl-60 print:!pl-0">
      <aside className="fixed inset-y-0 left-0 hidden w-60 border-r border-white/5 p-5 lg:block print:!hidden">
        {menu}
      </aside>
      <div className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-white/5 bg-[var(--color-midnight-navy)] px-4 py-3 lg:hidden print:hidden">
        <span className="truncate font-heading text-sm font-semibold">{name}</span>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="rounded-xl border border-white/15 px-4 py-2 text-sm font-medium"
        >
          Menu
        </button>
      </div>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" aria-describedby={undefined}>
          <SheetTitle className="sr-only">Menu</SheetTitle>
          {menu}
        </SheetContent>
      </Sheet>
      {children}
    </div>
  );
}
