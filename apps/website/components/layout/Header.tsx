'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  Button,
  LogoWordmark,
  Sheet,
  SheetContent,
  SheetTrigger,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@qriodine/ui';
import { cn } from '@qriodine/utils';
import { HEADER_NAV } from '@/lib/navigation';
import { CTAS } from '@/lib/ctas';
import { EASE_OUT_EXPO } from '@/lib/motion-presets';

function NavLink({
  href,
  label,
  external,
  onNavigate,
}: {
  href: string;
  label: string;
  external?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const isActive = !external && pathname === href;

  if (external) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="nav-link-underline text-sm text-[var(--color-soft-gray)] hover:text-[var(--color-qrio-teal)] transition-colors duration-300"
        onClick={onNavigate}
      >
        {label}
      </a>
    );
  }

  return (
    <Link
      href={href}
      data-active={isActive}
      className={cn(
        'nav-link-underline text-sm transition-colors duration-300 hover:text-[var(--color-qrio-teal)]',
        isActive ? 'text-[var(--color-qrio-teal)]' : 'text-[var(--color-soft-gray)]',
      )}
      onClick={onNavigate}
    >
      {label}
    </Link>
  );
}

export function Header() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <motion.header
      className={cn(
        'sticky top-0 z-50 border-b transition-[background-color,border-color,box-shadow] duration-500',
        scrolled
          ? 'border-[var(--color-soft-gray)]/15 bg-[var(--color-midnight-navy)]/95 shadow-[0_8px_32px_-8px_rgba(0,208,208,0.12)] backdrop-blur-xl'
          : 'border-[var(--color-soft-gray)]/5 bg-[var(--color-midnight-navy)]/90 backdrop-blur-md',
      )}
      style={{ height: 'var(--header-height)' }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
    >
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="logo-brand group shrink-0 min-w-0 transition-transform duration-300 hover:scale-[1.01] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-qrio-teal)]"
        >
          <LogoWordmark />
        </Link>

        <nav className="hidden items-center gap-6 lg:flex" aria-label="Main">
          {HEADER_NAV.map((item) =>
            item.children ? (
              <DropdownMenu key={item.label}>
                <DropdownMenuTrigger
                  className="inline-flex items-center gap-1 text-sm text-[var(--color-soft-gray)] outline-none transition-colors hover:text-[var(--color-qrio-teal)] focus-visible:text-[var(--color-qrio-teal)] data-[state=open]:text-[var(--color-qrio-teal)]"
                >
                  {item.label}
                  <svg className="h-3.5 w-3.5 opacity-70" viewBox="0 0 20 20" fill="currentColor" aria-hidden>
                    <path
                      fillRule="evenodd"
                      d="M5.23 7.21a.75.75 0 011.06.02L10 10.94l3.71-3.83a.75.75 0 111.08 1.04l-4.25 4.4a.75.75 0 01-1.08 0l-4.25-4.4a.75.75 0 01.02-1.06z"
                      clipRule="evenodd"
                    />
                  </svg>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="min-w-[200px]">
                  {item.children.map((child) => (
                    <DropdownMenuItem key={child.href} asChild>
                      <Link href={child.href}>{child.label}</Link>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <NavLink key={item.href} href={item.href} label={item.label} />
            ),
          )}
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          <Button asChild size="sm" className="btn-magnetic">
            <Link href={CTAS.bookDemo.href!}>{CTAS.bookDemo.label}</Link>
          </Button>
        </div>

        <div className="flex items-center gap-2 lg:hidden">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <button
                type="button"
                className="rounded-lg p-2 text-[var(--color-white)] transition-colors hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-qrio-teal)]"
                aria-label="Open menu"
              >
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>
            </SheetTrigger>
            <SheetContent side="right" className="flex flex-col gap-4 pt-12">
              <nav className="flex flex-col gap-3" aria-label="Mobile">
                {HEADER_NAV.flatMap((item) =>
                  item.children
                    ? item.children.map((child, i) => (
                        <motion.div
                          key={child.href}
                          initial={{ opacity: 0, x: 20 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: i * 0.05, ease: EASE_OUT_EXPO }}
                        >
                          <NavLink
                            href={child.href}
                            label={child.label}
                            onNavigate={() => setMobileOpen(false)}
                          />
                        </motion.div>
                      ))
                    : [
                        <motion.div
                          key={item.href}
                          initial={{ opacity: 0, x: 20 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ ease: EASE_OUT_EXPO }}
                        >
                          <NavLink
                            href={item.href}
                            label={item.label}
                            onNavigate={() => setMobileOpen(false)}
                          />
                        </motion.div>,
                      ],
                )}
              </nav>
              <Button asChild className="mt-4 btn-magnetic">
                <Link href="/demo" onClick={() => setMobileOpen(false)}>Book a Demo</Link>
              </Button>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </motion.header>
  );
}
