'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Button } from '@qriodine/ui';
import {
  Centered,
  Loaded,
  NavItem,
  Notice,
  SessionGate,
  Shell,
  useLoad,
  useSession,
} from '@qriodine/ui/portal';
import { demoSignIn } from '@/lib/config';
import { LiveOrdersProvider, useLiveOrders } from '@/lib/live-orders';
import { ME, Restaurant } from '@/lib/types';
import { LicenceGate, useLicence } from './LicenceGate';

const RestaurantContext = createContext<{ restaurant: Restaurant; reload: () => Promise<void> } | null>(
  null,
);

export function useRestaurant() {
  const context = useContext(RestaurantContext);
  if (!context) throw new Error('useRestaurant needs RestaurantApp');
  return context;
}

/** True when a QrioDine admin came here from the admin panel. They need no licence. */
const isAdminVisit = () =>
  new URLSearchParams(window.location.search).has('restaurant') ||
  sessionStorage.getItem(CHOSEN) !== null;

export function RestaurantApp({ children }: { children: React.ReactNode }) {
  // Only the browser knows, so the first render waits for it.
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  useEffect(() => setIsAdmin(isAdminVisit()), []);
  if (isAdmin === null) return null;
  if (isAdmin) {
    // Their admin session, kept apart from any owner or staff session on the same computer.
    return (
      <SessionGate
        portal="admin"
        roles={['SUPER_ADMIN']}
        signIn={{ title: 'QrioDine admin sign-in' }}
      >
        <ChooseRestaurant>{children}</ChooseRestaurant>
      </SessionGate>
    );
  }
  return (
    <LicenceGate>
      <SignedIn>{children}</SignedIn>
    </LicenceGate>
  );
}

function SignedIn({ children }: { children: React.ReactNode }) {
  return (
    <SessionGate
      portal="restaurant"
      roles={['RESTAURANT_OWNER', 'RESTAURANT_STAFF', 'SUPER_ADMIN']}
      signIn={{
        title: 'Sign in',
        demoEmail: demoSignIn.email,
        demoPassword: demoSignIn.password,
        forgotPasswordHref: '/forgot-password',
      }}
    >
      <ChooseRestaurant>{children}</ChooseRestaurant>
    </SessionGate>
  );
}

const CHOSEN = 'qriodine-restaurant';

/** Owners and staff have one restaurant. A platform admin says which one to open. */
function ChooseRestaurant({ children }: { children: React.ReactNode }) {
  const { api, user, signOut } = useSession();
  const isAdmin = user.role === 'SUPER_ADMIN';
  const [chosen, setChosen] = useState<string | null>(() => {
    if (!isAdmin) {
      api.restaurantId = null;
      return 'own';
    }
    const id =
      new URLSearchParams(window.location.search).get('restaurant') ??
      sessionStorage.getItem(CHOSEN);
    if (id) sessionStorage.setItem(CHOSEN, id);
    api.restaurantId = id;
    return id;
  });
  const choose = (id: string | null) => {
    if (id) sessionStorage.setItem(CHOSEN, id);
    else sessionStorage.removeItem(CHOSEN);
    api.restaurantId = id;
    setChosen(id);
  };

  if (!chosen) {
    return (
      <Centered title="Open a restaurant">
        <RestaurantPicker onChoose={choose} />
        <Button className="mx-auto mt-6 flex" variant="ghost" onClick={() => void signOut()}>
          Sign out
        </Button>
      </Centered>
    );
  }
  return (
    <Dashboard key={chosen} onLeave={isAdmin ? () => choose(null) : undefined}>
      {children}
    </Dashboard>
  );
}

function RestaurantPicker({ onChoose }: { onChoose: (id: string) => void }) {
  const restaurants = useLoad<{ id: string; name: string; city: string | null }[]>(
    '/admin/restaurants',
  );
  return (
    <Loaded source={restaurants}>
      {(list) => (
        <ul className="max-h-96 space-y-2 overflow-y-auto">
          {list.map(({ id, name, city }) => (
            <li key={id}>
              <button
                type="button"
                onClick={() => onChoose(id)}
                className="w-full rounded-xl bg-[var(--color-deep-navy)] px-4 py-3 text-left hover:brightness-125"
              >
                {name}
                {city && (
                  <span className="ml-2 text-sm text-[var(--color-soft-gray)]">{city}</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Loaded>
  );
}

function Dashboard({ onLeave, children }: { onLeave?: () => void; children: React.ReactNode }) {
  const { signOut } = useSession();
  const source = useLoad<Restaurant>(ME);
  if (!source.data) {
    return (
      <Centered>
        <Loaded source={source}>{() => null}</Loaded>
        {source.error && (
          <Button className="mx-auto mt-5 flex" variant="ghost" onClick={() => void signOut()}>
            Sign out
          </Button>
        )}
      </Centered>
    );
  }
  return (
    <RestaurantContext.Provider value={{ restaurant: source.data, reload: source.reload }}>
      <LiveOrdersProvider>
        <Frame onLeave={onLeave}>{children}</Frame>
      </LiveOrdersProvider>
    </RestaurantContext.Provider>
  );
}

const NAV: (NavItem & { ownerOnly?: boolean })[] = [
  { href: '/', label: 'Live orders' },
  { href: '/take-order', label: 'Take order' },
  { href: '/kitchen', label: 'Kitchen' },
  { href: '/history', label: 'Order history' },
  { href: '/tables', label: 'Tables & QR' },
  { href: '/menu', label: 'Menu' },
  { href: '/offers', label: 'Offers', ownerOnly: true },
  { href: '/guests', label: 'Guests & points', ownerOnly: true },
  { href: '/reports', label: 'Reports', ownerOnly: true },
  { href: '/feedback', label: 'Feedback', ownerOnly: true },
  { href: '/staff', label: 'Staff', ownerOnly: true },
  { href: '/settings', label: 'Settings' },
];

function Frame({ onLeave, children }: { onLeave?: () => void; children: React.ReactNode }) {
  const { isOwner } = useSession();
  const { restaurant } = useRestaurant();
  const { orders } = useLiveOrders();
  const pathname = usePathname();
  const waiting = orders?.filter(({ status }) => status === 'NEW').length;
  const isOff = ['EXPIRED', 'SUSPENDED', 'CANCELLED'].includes(restaurant.subscription?.status ?? '');

  return (
    <Shell
      name={restaurant.name}
      pathname={pathname}
      Link={Link}
      nav={NAV.filter(({ ownerOnly }) => isOwner || !ownerOnly).map((item) =>
        item.href === '/' ? { ...item, waiting } : item,
      )}
    >
      {onLeave && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--color-warm-gold)] px-4 py-2 text-sm text-[var(--color-midnight-navy)] sm:px-8 print:hidden">
          <span>You are working in {restaurant.name} as a QrioDine admin.</span>
          <button type="button" onClick={onLeave} className="font-semibold underline">
            Change restaurant
          </button>
        </div>
      )}
      {isOff && (
        <div className="px-4 pt-5 sm:px-8">
          <Notice tone="bad">
            This restaurant’s licence is not active, so guests cannot open the menu.
          </Notice>
        </div>
      )}
      <EndsSoon />
      {children}
    </Shell>
  );
}

const DAY_MS = 24 * 60 * 60 * 1000;

function EndsSoon() {
  const endsAt = useLicence()?.endsAt;
  if (!endsAt) return null;
  const days = Math.ceil((Date.parse(endsAt) - Date.now()) / DAY_MS);
  if (days > 7) return null;
  return (
    <div className="px-4 pt-5 sm:px-8">
      <Notice tone={days > 0 ? 'warn' : 'bad'}>
        {days > 0
          ? `Your QrioDine licence ends in ${days} ${days === 1 ? 'day' : 'days'}. `
          : 'Your QrioDine licence has ended and this program will lock soon. '}
        Ask QrioDine for a new key. The owner enters it under Settings.
      </Notice>
    </div>
  );
}
