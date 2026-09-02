import { describe, expect, it } from 'vitest';
import { validateDinelyDatabaseUrl } from '../prisma/seed/validate-database';
import { DEV_RESTAURANT_SLUGS } from '../prisma/seed/constants';

describe('DB-003 seed safety', () => {
  it('allows DineLy database on port 5433', () => {
    expect(() =>
      validateDinelyDatabaseUrl(
        'postgresql://dinely:dinely_dev_password@localhost:5433/dinely',
      ),
    ).not.toThrow();
  });

  it('refuses port 5432', () => {
    expect(() =>
      validateDinelyDatabaseUrl(
        'postgresql://dinely:secret@localhost:5432/dinely',
      ),
    ).toThrow(/port 5432/);
  });

  it('refuses non-dinely database name', () => {
    expect(() =>
      validateDinelyDatabaseUrl(
        'postgresql://dinely:secret@localhost:5433/profytron',
      ),
    ).toThrow(/database must be "dinely"/);
  });

  it('refuses non-dinely database user', () => {
    expect(() =>
      validateDinelyDatabaseUrl(
        'postgresql://postgres:secret@localhost:5433/dinely',
      ),
    ).toThrow(/user must be "dinely"/);
  });

  it('defines two development restaurant slugs', () => {
    expect(DEV_RESTAURANT_SLUGS).toEqual([
      'spice-garden-dev',
      'coastal-cafe-dev',
    ]);
  });
});
