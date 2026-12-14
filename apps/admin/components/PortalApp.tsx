'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button, Input, LogoWordmark } from '@qriodine/ui';
import { portalConfig } from '@/lib/config';
import {
  clearSession,
  login,
  readSession,
  saveSession,
  type LoginUser,
} from '@/lib/auth';

export function PortalApp({
  title,
  subtitle,
}: {
  title: string;
  subtitle: string;
}) {
  const [email, setEmail] = useState(portalConfig.defaultEmail);
  const [password, setPassword] = useState(portalConfig.defaultPassword);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [session, setSession] = useState<{ accessToken: string; user: LoginUser } | null>(null);

  useEffect(() => {
    setSession(readSession());
  }, []);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const result = await login(email.trim(), password);
    setLoading(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    saveSession(result.accessToken, result.user);
    setSession({ accessToken: result.accessToken, user: result.user });
  };

  const onLogout = () => {
    clearSession();
    setSession(null);
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <Link href={portalConfig.websiteUrl} className="inline-block">
            <LogoWordmark />
          </Link>
          <h1 className="mt-6 font-heading text-2xl font-semibold text-[var(--color-white)]">{title}</h1>
          <p className="mt-2 text-sm text-[var(--color-soft-gray)]">{subtitle}</p>
        </div>

        {session ? (
          <div className="rounded-2xl border border-[var(--color-qrio-teal)]/30 bg-[var(--color-deep-navy)] p-6">
            <p className="text-sm text-[var(--color-qrio-teal)]">Signed in</p>
            <p className="mt-2 font-heading text-lg text-[var(--color-white)]">
              {session.user.firstName ?? 'User'} {session.user.lastName ?? ''}
            </p>
            <p className="mt-1 text-sm text-[var(--color-soft-gray)]">{session.user.email}</p>
            <p className="mt-1 text-xs text-[var(--color-medium-gray)]">Role: {session.user.role}</p>
            <p className="mt-4 text-xs text-[var(--color-medium-gray)]">
              Full admin dashboard UI is coming soon. Your session is active — API login succeeded.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button type="button" variant="outline" onClick={onLogout}>Sign out</Button>
              <Button asChild variant="ghost">
                <a href={portalConfig.websiteUrl}>Back to website</a>
              </Button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={onSubmit}
            className="rounded-2xl border border-[var(--color-soft-gray)]/15 bg-[var(--color-deep-navy)] p-6"
          >
            {portalConfig.defaultPassword && (
              <div className="mb-4 rounded-lg border border-[var(--color-qrio-teal)]/20 bg-[#081620] p-3 text-xs text-[var(--color-soft-gray)]">
                <p className="font-medium text-[var(--color-white)]">Demo credentials</p>
                <p className="mt-1 font-mono">{portalConfig.defaultEmail}</p>
                <p className="font-mono text-[var(--color-qrio-teal)]">{portalConfig.defaultPassword}</p>
              </div>
            )}

            <Input
              name="email"
              label="Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={loading}
            />
            <div className="mt-4">
              <Input
                name="password"
                label="Password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={loading}
              />
            </div>

            {error && (
              <p className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                {error}
              </p>
            )}

            <Button type="submit" className="mt-6 w-full" disabled={loading}>
              {loading ? 'Signing in…' : 'Sign in'}
            </Button>

            <p className="mt-4 text-center text-xs text-[var(--color-medium-gray)]">
              <a href={portalConfig.websiteUrl} className="hover:text-[var(--color-qrio-teal)]">
                ← Back to QrioDine website
              </a>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
