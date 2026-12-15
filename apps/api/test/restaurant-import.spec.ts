import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { afterAll, describe, expect, it } from 'vitest';
import { applyImport } from '../prisma/import/apply';
import { parseCsv } from '../prisma/import/csv';
import { validateImport } from '../prisma/import/validate';

const restaurant = { name: 'Import Test', slug: `import-test-${randomUUID()}`, tables: ['T1'] };
const dish = {
  category: 'Cat', name: 'Dish', price_inr: '120.50', available: 'yes',
  dietary_type: '', image_file: 'a.jpg', source_ref: 'test',
};
const okImage = () => ({ bytes: 10, hash: 'abc' });
const check = (rows: unknown, r: unknown = restaurant) => validateImport(r, rows, okImage);

describe('restaurant import validation', () => {
  it('parses quoted commas, quotes, newlines, BOM and CRLF', () => {
    expect(parseCsv('﻿name,description\r\n"A, B","say ""hi""\nthere"\r\n,\r\n')).toEqual([
      { name: 'A, B', description: 'say "hi"\nthere' },
    ]);
    expect(() => parseCsv('a,b\n1,2,3')).toThrow(/more cells/);
    expect(() => parseCsv('a\n"open')).toThrow(/unclosed/);
  });

  it('keeps missing dietary type as null with a warning, never a guess', () => {
    const { data, errors, warnings } = check([dish]);
    expect(errors).toEqual([]);
    expect(data.items[0]).toMatchObject({ dietaryType: null, price: '120.50', featuredWeight: 1 });
    expect(warnings.join()).toContain('dietary_type not supplied');
  });

  it.each([
    [{ price_inr: '' }, 'price_inr'],
    [{ price_inr: '-5' }, 'price_inr'],
    [{ price_inr: '₹120' }, 'price_inr'],
    [{ available: '' }, 'available'],
    [{ dietary_type: 'maybe' }, 'dietary_type'],
    [{ source_ref: '' }, 'source_ref'],
    [{ featured_weight: '101' }, 'featured_weight'],
    [{ image_file: 'a.gif' }, 'image_file'],
    [{ surprise: 'x' }, 'unknown column'],
    [{ name: '' }, 'name is required'],
  ])('rejects %j', (override, message) => {
    expect(check([{ ...dish, ...override }]).errors.join()).toContain(message);
  });

  it('rejects duplicates, empty menus and bad restaurants', () => {
    expect(check([dish, dish]).errors.join()).toContain('duplicate dish');
    expect(check([]).errors.join()).toContain('no dishes');
    expect(check([dish], {}).errors).toHaveLength(3);
  });

  it('ships templates that are empty and match the validator', () => {
    const dir = join(__dirname, '../../../docs/restaurant-import/templates');
    const header = readFileSync(join(dir, 'menu.csv'), 'utf8');
    expect(parseCsv(header)).toEqual([]);
    const row = Object.fromEntries(header.trim().split(',').map((key) => [key, '']));
    expect(check([row]).errors.join()).not.toContain('unknown column');
    expect(JSON.parse(readFileSync(join(dir, 'menu.json'), 'utf8'))).toEqual([]);
  });
});

describe('restaurant import (integration — QrioDine dev DB)', () => {
  const prisma = new PrismaClient({
    datasourceUrl: process.env.DATABASE_URL ?? 'postgresql://dinely:dinely_dev_password@localhost:5433/dinely',
  });

  afterAll(async () => {
    const found = await prisma.restaurant.findUnique({ where: { slug: restaurant.slug } });
    if (found) {
      const where = { restaurantId: found.id };
      await prisma.qrCode.deleteMany({ where });
      await prisma.restaurantTable.deleteMany({ where });
      await prisma.menuItem.deleteMany({ where });
      await prisma.mediaAsset.deleteMany({ where });
      await prisma.menuCategory.deleteMany({ where });
      await prisma.subscription.deleteMany({ where });
      await prisma.restaurantSettings.deleteMany({ where });
      await prisma.restaurant.delete({ where: { id: found.id } });
    }
    await prisma.$disconnect();
  });

  it('is repeatable: updates prices, hides removed dishes, keeps printed QR codes valid', async () => {
    const photo = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
    const readPhoto = () => photo;
    const first = await applyImport(prisma, check([dish, { ...dish, name: 'Old' }]).data, readPhoto);
    expect(first).toMatchObject({ created: 2, updated: 0, hidden: 0 });

    const second = await applyImport(prisma, check([{ ...dish, price_inr: '130' }]).data, readPhoto);
    expect(second).toMatchObject({ created: 0, updated: 1, hidden: 1 });
    expect(second.tables).toEqual(first.tables);

    const item = await prisma.menuItem.findFirstOrThrow({
      where: { restaurantId: first.restaurantId, isActive: true },
    });
    expect(item).toMatchObject({ name: 'Dish', dietaryType: null });
    // Two dishes and two imports, but one stored photo.
    const assets = await prisma.mediaAsset.findMany({ where: { restaurantId: first.restaurantId } });
    expect(assets).toHaveLength(1);
    expect(item.imageUrl).toBe(`/api/v1/public/media/${assets[0]?.id}`);
    expect(assets[0]?.contentType).toBe('image/jpeg');
    expect(Buffer.from(assets[0]?.data ?? [])).toEqual(photo);
    expect(item.basePrice.toFixed(2)).toBe('130.00');
  });
});
