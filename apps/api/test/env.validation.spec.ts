import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { validateEnvironment } from '../src/config/env.validation';

const live = {
  NODE_ENV: 'production',
  PORT: '3103',
  DATABASE_URL: 'postgresql://user:password@db.example.com/qriodine',
  REDIS_URL: 'rediss://redis.example.com',
  JWT_SECRET: 'a'.repeat(64),
  CUSTOMER_APP_URL: 'https://menu.example.com',
  RESTAURANT_APP_URL: 'https://dashboard.example.com',
  ADMIN_APP_URL: 'https://admin.example.com',
};

describe('production settings', () => {
  it('accepts a complete set', () => {
    expect(validateEnvironment(live).NODE_ENV).toBe('production');
  });

  it.each([
    [{ JWT_SECRET: 'short' }, 'JWT_SECRET'],
    [{ JWT_SECRET: 'replace-with-64-char-hex-secret-for-local-development-only' }, 'JWT_SECRET'],
    [{ CUSTOMER_APP_URL: 'http://localhost:3100' }, 'CUSTOMER_APP_URL'],
    [{ ADMIN_APP_URL: undefined }, 'ADMIN_APP_URL'],
  ])('refuses %j', (change, name) => {
    expect(() => validateEnvironment({ ...live, ...change })).toThrow(name);
  });

  it('does not bother developers', () => {
    const local = { ...live, NODE_ENV: 'development', CUSTOMER_APP_URL: 'http://localhost:3100' };
    expect(validateEnvironment({ ...local, JWT_SECRET: 'dev' }).NODE_ENV).toBe('development');
  });
});
