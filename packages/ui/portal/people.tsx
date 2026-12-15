'use client';

import * as React from 'react';
import { Button } from '../src';
import { formatDateTime } from './format';
import { useAction } from './hooks';
import { Badge, Form, Modal, SecretOnce, Table, TextField, useFeedback } from './parts';
import { useSession } from './session';

export interface Person {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  isActive: boolean;
  lastLoginAt: string | null;
  role: 'OWNER' | 'STAFF';
}

export interface Credentials {
  userId: string;
  email: string;
  temporaryPassword: string;
}

/** People who can sign in to one restaurant, with sign-in help and an off switch. */
export function PeopleTable({
  people,
  peopleUrl,
  canManage,
  onSaved,
}: {
  people: Person[];
  /** `${peopleUrl}/:id` switches a person on or off, `…/reset-password` makes a new password. */
  peopleUrl: string;
  canManage: (person: Person) => boolean;
  onSaved: () => Promise<void>;
}) {
  const { api } = useSession();
  const { confirm } = useFeedback();
  const { run, busy } = useAction();
  const [credentials, setCredentials] = React.useState<Credentials | null>(null);

  async function reset(person: Person) {
    const isSure = await confirm({
      title: 'Make a new password?',
      text: `${person.email} is signed out everywhere and needs the new password to come back.`,
      action: 'Make new password',
    });
    if (!isSure) return;
    await run(async () =>
      setCredentials(await api.post<Credentials>(`${peopleUrl}/${person.id}/reset-password`)),
    );
  }

  async function setActive(person: Person, isActive: boolean) {
    const isSure =
      isActive ||
      (await confirm({
        title: `Stop access for ${person.email}?`,
        text: 'They are signed out at once. You can let them back in later.',
        action: 'Stop access',
      }));
    if (!isSure) return;
    await run(async () => {
      await api.patch(`${peopleUrl}/${person.id}`, { isActive });
      await onSaved();
    });
  }

  return (
    <>
      <Table head={['Name', 'Email', 'Role', 'Last sign-in', '']}>
        {people.map((person) => (
          <tr key={person.id}>
            <td className="whitespace-nowrap">
              {[person.firstName, person.lastName].filter(Boolean).join(' ') || '—'}{' '}
              {!person.isActive && <Badge tone="bad">No access</Badge>}
            </td>
            <td>{person.email}</td>
            <td>{person.role === 'OWNER' ? 'Owner' : 'Staff'}</td>
            <td className="whitespace-nowrap">
              {person.lastLoginAt ? formatDateTime(person.lastLoginAt) : 'Never'}
            </td>
            <td>
              {canManage(person) && (
                <div className="flex justify-end gap-1 whitespace-nowrap">
                  <Button size="sm" variant="ghost" disabled={busy} onClick={() => void reset(person)}>
                    New password
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => void setActive(person, !person.isActive)}
                  >
                    {person.isActive ? 'Stop access' : 'Let back in'}
                  </Button>
                </div>
              )}
            </td>
          </tr>
        ))}
      </Table>
      {credentials && (
        <CredentialsDialog credentials={credentials} onClose={() => setCredentials(null)} />
      )}
    </>
  );
}

export function CredentialsDialog({
  credentials,
  licenceKey,
  onClose,
}: {
  credentials: Credentials;
  /** Shown as well when a new restaurant was just made. */
  licenceKey?: string | null;
  onClose: () => void;
}) {
  return (
    <Modal title="Sign-in details" onClose={onClose}>
      <p className="mb-4 text-sm">
        Give these to the person yourself. Ask them to change the password in Settings after signing
        in.
      </p>
      {licenceKey && (
        <div className="mb-4">
          <SecretOnce label="Licence key for the software" value={licenceKey} />
        </div>
      )}
      <SecretOnce
        label={`Password for ${credentials.email}`}
        value={credentials.temporaryPassword}
        copyText={`Email: ${credentials.email}\nPassword: ${credentials.temporaryPassword}`}
      />
      <Button className="mt-5 w-full" onClick={onClose}>
        Done
      </Button>
    </Modal>
  );
}

/** Adds a person, then shows the password made for them. */
export function AddPersonDialog({
  title,
  addUrl,
  onClose,
  onSaved,
}: {
  title: string;
  addUrl: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { api } = useSession();
  const [form, setForm] = React.useState({ firstName: '', lastName: '', email: '' });
  const [credentials, setCredentials] = React.useState<Credentials | null>(null);
  if (credentials) return <CredentialsDialog credentials={credentials} onClose={onClose} />;
  return (
    <Modal title={title} onClose={onClose}>
      <Form
        submitLabel="Add"
        onCancel={onClose}
        onSubmit={async () => {
          setCredentials(await api.post<Credentials>(addUrl, form));
          await onSaved();
        }}
      >
        <div className="flex gap-4">
          <TextField
            label="First name"
            required
            maxLength={100}
            value={form.firstName}
            onChange={(event) => setForm({ ...form, firstName: event.target.value })}
          />
          <TextField
            label="Last name"
            maxLength={100}
            value={form.lastName}
            onChange={(event) => setForm({ ...form, lastName: event.target.value })}
          />
        </div>
        <TextField
          label="Email (used to sign in)"
          type="email"
          required
          maxLength={255}
          value={form.email}
          onChange={(event) => setForm({ ...form, email: event.target.value })}
        />
      </Form>
    </Modal>
  );
}
