'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { Button } from '@qriodine/ui';
import {
  ApiError,
  Centered,
  Form,
  formatDate,
  LOCKED_EVENT,
  messageOf,
  PortalApi,
  TextField,
} from '@qriodine/ui/portal';

interface Licence {
  state: 'none' | 'ok' | 'ended' | 'suspended';
  restaurant: string | null;
  endsAt: string | null;
}

declare global {
  interface Window {
    /** The computer's name, set by the QrioDine program for Windows. */
    qriodineDevice?: string;
  }
}

const LicenceContext = createContext<Licence | null>(null);
/** Null for a platform admin, who needs no licence. */
export const useLicence = () => useContext(LicenceContext);

const RECHECK_MS = 60 * 60 * 1000;

const deviceName = () =>
  window.qriodineDevice ||
  (/Android|iPhone|iPad/.exec(navigator.userAgent)?.[0] ?? 'Computer') + ' (browser)';

/** Nothing of the restaurant software shows until this device is unlocked with a licence key. */
export function LicenceGate({ children }: { children: React.ReactNode }) {
  const [api] = useState(() => new PortalApi('restaurant'));
  const [licence, setLicence] = useState<Licence | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [checks, setChecks] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    api.publicGet<Licence>('/licence').then(
      (next) => {
        if (!isCurrent) return;
        setLicence(next);
        setProblem(null);
      },
      (error: unknown) => isCurrent && setProblem(messageOf(error)),
    );
    return () => {
      isCurrent = false;
    };
  }, [api, checks]);

  useEffect(() => {
    const check = () => setChecks((count) => count + 1);
    const timer = setInterval(check, RECHECK_MS);
    window.addEventListener(LOCKED_EVENT, check); // the API refused something: find out why
    return () => {
      clearInterval(timer);
      window.removeEventListener(LOCKED_EVENT, check);
    };
  }, []);

  if (!licence) {
    return (
      <Centered>
        <p role="status" className="text-center text-sm text-[var(--color-soft-gray)]">
          {problem ?? 'Loading…'}
        </p>
        {problem && (
          <Button
            className="mx-auto mt-5 flex"
            variant="secondary"
            onClick={() => setChecks((count) => count + 1)}
          >
            Try again
          </Button>
        )}
      </Centered>
    );
  }
  if (licence.state !== 'ok') {
    return (
      <EnterKey
        licence={licence}
        onActivate={async (key) =>
          setLicence(
            await api.publicPost<Licence>('/licence/activate', { key, device: deviceName() }),
          )
        }
      />
    );
  }
  return <LicenceContext.Provider value={licence}>{children}</LicenceContext.Provider>;
}

function EnterKey({
  licence,
  onActivate,
}: {
  licence: Licence;
  onActivate: (key: string) => Promise<void>;
}) {
  const [key, setKey] = useState('');
  if (licence.state === 'suspended') {
    return (
      <Centered title="Licence paused">
        <p className="text-center text-sm leading-relaxed">
          QrioDine has paused the licence of {licence.restaurant}. Please contact QrioDine.
        </p>
      </Centered>
    );
  }
  const hasEnded = licence.state === 'ended';
  return (
    <Centered title={hasEnded ? 'Your licence has ended' : 'Activate QrioDine'}>
      <p className="mb-6 text-center text-sm leading-relaxed text-[var(--color-soft-gray)]">
        {hasEnded
          ? `The licence of ${licence.restaurant} ended${licence.endsAt ? ` on ${formatDate(licence.endsAt)}` : ''}. Your menu, orders and reports are safe. Enter a new key to continue.`
          : 'Enter the licence key QrioDine gave you. You do this once on each device.'}
      </p>
      <Form
        submitLabel="Activate"
        onSubmit={async () => {
          try {
            await onActivate(key);
          } catch (error) {
            if (error instanceof ApiError && error.code === 'VALIDATION_ERROR') {
              throw new Error('This licence key is not valid. Check it and try again.');
            }
            throw error;
          }
        }}
      >
        <TextField
          label="Licence key"
          placeholder="QRIO-XXXXX-XXXXX-XXXXX-XXXXX"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          required
          maxLength={60}
          className="font-mono"
          value={key}
          onChange={(event) => setKey(event.target.value.toUpperCase())}
        />
      </Form>
    </Centered>
  );
}
