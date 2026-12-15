'use client';

import * as React from 'react';
import { Button, LogoWordmark } from '../src';
import { PortalApi, PortalName, PortalUser } from './api';
import { FeedbackProvider, Form, messageOf, TextField, useFeedback } from './parts';

interface Session {
  api: PortalApi;
  user: PortalUser;
  /** May change things: the restaurant's owner, or a platform admin. */
  isOwner: boolean;
  signOut: () => Promise<void>;
}
const SessionContext = React.createContext<Session | null>(null);

export function useSession(): Session {
  const session = React.useContext(SessionContext);
  if (!session) throw new Error('useSession needs a SessionGate');
  return session;
}

export interface SignInProps {
  title: string;
  /** Filled in during local development only. */
  demoEmail?: string;
  demoPassword?: string;
  forgotPasswordHref?: string;
}

/** Shows its children to signed-in people with one of `roles`, and the sign-in form to others. */
export function SessionGate({
  portal,
  roles,
  signIn,
  children,
}: {
  portal: PortalName;
  roles: PortalUser['role'][];
  signIn: SignInProps;
  children: React.ReactNode;
}) {
  const [api] = React.useState(() => new PortalApi(portal));
  const [user, setUser] = React.useState<PortalUser | null | 'loading'>('loading');
  const [problem, setProblem] = React.useState<string | null>(null);

  const resume = React.useCallback(() => {
    setProblem(null);
    api.resume().then(setUser, (error: unknown) => setProblem(messageOf(error)));
  }, [api]);

  React.useEffect(() => {
    api.onSignedOut = () => setUser(null);
    resume();
  }, [api, resume]);

  const signOut = React.useCallback(async () => {
    await api.signOut();
    setUser(null);
  }, [api]);

  if (problem || user === 'loading') {
    return (
      <Centered>
        <p role="status" className="text-center text-sm text-[var(--color-soft-gray)]">
          {problem ?? 'Loading…'}
        </p>
        {problem && (
          <Button className="mx-auto mt-5 flex" variant="secondary" onClick={resume}>
            Try again
          </Button>
        )}
      </Centered>
    );
  }
  if (!user) {
    return (
      <SignIn
        {...signIn}
        onSubmit={async (email, password) => setUser(await api.signIn(email, password))}
      />
    );
  }
  if (!roles.includes(user.role)) {
    return (
      <Centered>
        <p className="text-center text-sm">
          {user.email} cannot use this page. Sign in with a different account.
        </p>
        <Button className="mx-auto mt-5 flex" variant="secondary" onClick={() => void signOut()}>
          Sign out
        </Button>
      </Centered>
    );
  }
  return (
    <SessionContext.Provider
      value={{ api, user, isOwner: user.role !== 'RESTAURANT_STAFF', signOut }}
    >
      <FeedbackProvider>{children}</FeedbackProvider>
    </SessionContext.Provider>
  );
}

export function Centered({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <LogoWordmark />
        </div>
        {title && <h1 className="mb-6 text-center font-heading text-2xl font-semibold">{title}</h1>}
        {children}
      </div>
    </main>
  );
}

function SignIn({
  title,
  demoEmail = '',
  demoPassword = '',
  forgotPasswordHref,
  onSubmit,
}: SignInProps & { onSubmit: (email: string, password: string) => Promise<void> }) {
  const [email, setEmail] = React.useState(demoEmail);
  const [password, setPassword] = React.useState(demoPassword);
  return (
    <Centered title={title}>
      <Form submitLabel="Sign in" onSubmit={() => onSubmit(email.trim(), password)}>
        <TextField
          label="Email"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </Form>
      {forgotPasswordHref && (
        <p className="mt-6 text-center text-sm">
          <a href={forgotPasswordHref} className="text-[var(--color-aqua-teal)] hover:underline">
            Forgotten your password?
          </a>
        </p>
      )}
    </Centered>
  );
}

export function ForgotPassword({ portal }: { portal: PortalName }) {
  const [email, setEmail] = React.useState('');
  const [sent, setSent] = React.useState(false);
  return (
    <Centered title="Reset your password">
      {sent ? (
        <p className="text-center text-sm">
          If {email} has an account, a reset link is on its way. The link works for one hour.
        </p>
      ) : (
        <Form
          submitLabel="Send reset link"
          onSubmit={async () => {
            await new PortalApi(portal).publicPost('/auth/forgot-password', { email: email.trim() });
            setSent(true);
          }}
        >
          <TextField
            label="Email"
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </Form>
      )}
      <BackToSignIn />
    </Centered>
  );
}

export function ResetPassword({ portal }: { portal: PortalName }) {
  const [password, setPassword] = React.useState('');
  const [done, setDone] = React.useState(false);
  return (
    <Centered title="Choose a new password">
      {done ? (
        <p className="text-center text-sm">Your password is changed. You can sign in now.</p>
      ) : (
        <Form
          submitLabel="Save password"
          onSubmit={async () => {
            const token = new URLSearchParams(window.location.search).get('token') ?? '';
            await new PortalApi(portal).publicPost('/auth/reset-password', {
              token,
              newPassword: password,
            });
            setDone(true);
          }}
        >
          <NewPasswordField value={password} onChange={setPassword} />
        </Form>
      )}
      <BackToSignIn />
    </Centered>
  );
}

const BackToSignIn = () => (
  <p className="mt-6 text-center text-sm">
    <a href="/" className="text-[var(--color-aqua-teal)] hover:underline">
      Back to sign in
    </a>
  </p>
);

const NewPasswordField = ({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) => (
  <TextField
    label="New password"
    type="password"
    autoComplete="new-password"
    minLength={8}
    maxLength={72}
    required
    hint="At least 8 characters."
    value={value}
    onChange={(event) => onChange(event.target.value)}
  />
);

/** Changing it signs out every other device, then signs this one back in. */
export function ChangePasswordForm() {
  const { api, user } = useSession();
  const { toast } = useFeedback();
  const [current, setCurrent] = React.useState('');
  const [next, setNext] = React.useState('');
  return (
    <Form
      submitLabel="Change password"
      onSubmit={async () => {
        await api.post('/auth/change-password', { currentPassword: current, newPassword: next });
        await api.signIn(user.email, next);
        setCurrent('');
        setNext('');
        toast('Password changed. Other devices are signed out.');
      }}
    >
      <TextField
        label="Current password"
        type="password"
        autoComplete="current-password"
        required
        value={current}
        onChange={(event) => setCurrent(event.target.value)}
      />
      <NewPasswordField value={next} onChange={setNext} />
    </Form>
  );
}
