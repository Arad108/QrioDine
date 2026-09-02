'use client';

import Link from 'next/link';
import { Button, LogoWordmark } from '@qriodine/ui';
import {
  CTAS,
  FOOTER_NAV,
  FOOTER_QUICK_LINKS,
  type FooterLink,
} from '@/lib/navigation';
import { siteConfig } from '@/lib/site-config';
import { ContactInfo } from '@/components/ContactInfo';
import { Reveal } from '@/components/motion/Reveal';

function FooterLinkList({
  title,
  links,
}: {
  title: string;
  links: readonly FooterLink[];
}) {
  return (
    <div>
      <h3 className="font-heading text-sm font-semibold text-[var(--color-white)]">{title}</h3>
      <ul className="mt-3 space-y-2">
        {links.map((item) => (
          <li key={`${title}-${item.href}`}>
            {item.external ? (
              <a
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block text-sm text-[var(--color-soft-gray)] transition-all duration-300 hover:translate-x-0.5 hover:text-[var(--color-qrio-teal)]"
              >
                {item.label}
              </a>
            ) : (
              <Link
                href={item.href}
                className="inline-block text-sm text-[var(--color-soft-gray)] transition-all duration-300 hover:translate-x-0.5 hover:text-[var(--color-qrio-teal)]"
              >
                {item.label}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Footer() {
  return (
    <footer className="border-t border-[var(--color-soft-gray)]/10 bg-[var(--color-midnight-navy)]">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-12 lg:gap-8">
          <div className="lg:col-span-4">
            <Reveal>
              <Link href="/" className="logo-brand group inline-block">
                <LogoWordmark />
              </Link>
              <p className="mt-4 max-w-sm text-sm text-[var(--color-soft-gray)]">{siteConfig.mission}</p>

              <div className="mt-6 flex flex-wrap gap-3">
                <Button asChild size="sm" className="btn-magnetic">
                  <Link href={CTAS.bookDemo.href!}>{CTAS.bookDemo.label}</Link>
                </Button>
                <Button asChild size="sm" variant="outline">
                  <Link href={CTAS.contact.href!}>{CTAS.contact.label}</Link>
                </Button>
              </div>

              <div className="mt-6">
                <h3 className="font-heading text-sm font-semibold text-[var(--color-white)]">Contact</h3>
                <ContactInfo className="mt-3" showLabels={false} />
              </div>
            </Reveal>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:col-span-2 lg:col-span-8">
            <FooterLinkList title="Product" links={FOOTER_NAV.product} />
            <FooterLinkList title="Solutions" links={FOOTER_NAV.solutions} />
            <FooterLinkList title="Company" links={FOOTER_NAV.company} />
            <FooterLinkList title="Legal" links={FOOTER_NAV.legal} />
          </div>
        </div>

        <Reveal delay={0.15}>
          <div className="mt-10 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-[var(--color-soft-gray)]/10 pt-6">
            {FOOTER_QUICK_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="text-xs text-[var(--color-medium-gray)] transition-colors hover:text-[var(--color-qrio-teal)]"
              >
                {link.label}
              </Link>
            ))}
          </div>
          <p className="mt-4 text-center text-xs text-[var(--color-medium-gray)]">
            © {new Date().getFullYear()} QrioDine. Digital Dining Solutions.
          </p>
        </Reveal>
      </div>
    </footer>
  );
}
