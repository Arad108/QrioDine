'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { SessionGate, Shell } from '@qriodine/ui/portal';
import { demoSignIn } from '@/lib/config';

const NAV = [
  { href: '/', label: 'Overview' },
  { href: '/restaurants', label: 'Restaurants' },
  { href: '/plans', label: 'Plans' },
  { href: '/activity', label: 'Activity' },
  { href: '/account', label: 'My account' },
];

export function AdminApp({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <SessionGate
      portal="admin"
      roles={['SUPER_ADMIN']}
      signIn={{
        title: 'QrioDine admin',
        demoEmail: demoSignIn.email,
        demoPassword: demoSignIn.password,
      }}
    >
      <Shell nav={NAV} name="Admin" pathname={pathname} Link={Link}>
        {children}
      </Shell>
    </SessionGate>
  );
}
