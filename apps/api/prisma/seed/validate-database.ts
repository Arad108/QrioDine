/**
 * Refuses to seed unless DATABASE_URL clearly points to the DineLy database.
 * Never targets Profytron or unknown PostgreSQL instances.
 */
export function validateDinelyDatabaseUrl(databaseUrl: string | undefined): void {
  if (!databaseUrl?.trim()) {
    throw new Error(
      'DATABASE_URL is required. Seed aborted — will not connect to an unknown database.',
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(databaseUrl.replace(/^postgresql:/, 'http:'));
  } catch {
    throw new Error('DATABASE_URL has an invalid format. Seed aborted.');
  }

  const database = parsed.pathname.replace(/^\//, '').split('?')[0];
  const user = decodeURIComponent(parsed.username);
  const port = parsed.port || '5432';
  const host = parsed.hostname;

  if (database !== 'dinely') {
    throw new Error(
      `Refusing seed: database must be "dinely", got "${database}". ` +
        'This protects against seeding Profytron or other databases.',
    );
  }

  if (user !== 'dinely') {
    throw new Error(
      `Refusing seed: PostgreSQL user must be "dinely", got "${user}".`,
    );
  }

  if (port === '5432') {
    throw new Error(
      'Refusing seed: port 5432 is not allowed. ' +
        'Use the DineLy PostgreSQL instance on port 5433 ' +
        '(or docker compose -p dinely up dinely-postgres).',
    );
  }

  if (port !== '5433') {
    throw new Error(
      `Refusing seed: unexpected port ${port}. ` +
        'DineLy development PostgreSQL uses port 5433.',
    );
  }

  const allowedHosts = new Set(['localhost', '127.0.0.1', 'dinely-postgres']);
  if (!allowedHosts.has(host)) {
    throw new Error(
      `Refusing seed: host "${host}" is not a known DineLy development host.`,
    );
  }
}
