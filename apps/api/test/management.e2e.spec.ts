import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { line, ManagementApp, Venue } from './support/management-app';

describe('Restaurant and platform management (full API — QrioDine dev DB)', () => {
  const api = new ManagementApp();
  let a: Venue;
  let b: Venue;

  beforeAll(async () => {
    await api.start();
    a = await api.venue('Café Test & Co.');
    b = await api.venue('Café Test & Co.');
  }, 60_000);
  afterAll(() => api.stop(), 60_000);

  describe('access', () => {
    it('keeps restaurants apart', async () => {
      const dish = await api.dish(a);
      const { data: placed } = await api.order(a, [line(dish.id)]);
      const attempts = await Promise.all([
        api.call('PATCH', `/restaurants/me/menu/items/${dish.id}`, b.owner, { price: '1' }),
        api.call('DELETE', `/restaurants/me/menu/items/${dish.id}`, b.owner),
        api.call('PATCH', `/restaurants/me/menu/categories/${a.categoryId}`, b.owner, { name: 'X' }),
        api.call('PATCH', `/restaurants/me/tables/${a.tableId}`, b.owner, { name: 'X' }),
        api.call('DELETE', `/restaurants/me/tables/${a.tableId}`, b.owner),
        api.call('GET', `/restaurants/me/orders/${placed.id}`, b.owner),
        api.move(b, placed.id, 'ACCEPTED'),
        api.payCash(b, placed.id),
        api.call('POST', `/restaurants/me/orders/${placed.id}/refund`, b.owner),
      ]);
      expect(attempts.map(({ status }) => status)).toEqual(Array(attempts.length).fill(404));
      expect((await api.quote(b, [line(dish.id)])).code).toBe('ITEM_UNAVAILABLE');
    });

    it('refuses owners and visitors in the admin panel', async () => {
      expect((await api.call('GET', '/admin/restaurants', a.owner)).status).toBe(403);
      expect((await api.call('GET', '/admin/restaurants')).status).toBe(401);
      expect((await api.call('GET', '/restaurants/me/menu')).status).toBe(401);
    });

    it('lets staff serve but not manage, and stops them when deactivated', async () => {
      const email = `staff-${randomUUID()}@test.qriodine.local`;
      const people = '/restaurants/me/staff';
      const added = await api.call('POST', people, a.owner, { email, firstName: 'Sam' });
      expect(added.status, added.message).toBe(201);
      const login = await api.call('POST', '/auth/login', null, {
        email,
        password: added.data.temporaryPassword,
      });
      const staff = login.data.accessToken;
      const dish = await api.dish(a);
      const item = `/restaurants/me/menu/items/${dish.id}`;

      const allowed = [
        await api.call('PATCH', `${item}/availability`, staff, { isAvailable: false }),
        await api.call('GET', '/restaurants/me/orders/live', staff),
      ];
      expect(allowed.map(({ status }) => status)).toEqual([200, 200]);
      const refused = [
        await api.call('PATCH', item, staff, { price: '1' }),
        await api.call('POST', '/restaurants/me/tables', staff, { names: ['X'] }),
        await api.call('GET', people, staff),
        await api.settings({ ...a, owner: staff }, { gstEnabled: true }),
      ];
      expect(refused.map(({ status }) => status)).toEqual([403, 403, 403, 403]);

      // The test plan allows one staff account.
      const second = await api.call('POST', people, a.owner, { email: `x${email}`, firstName: 'B' });
      expect(second.code).toBe('PLAN_LIMIT_REACHED');

      await api.call('PATCH', `${people}/${added.data.userId}`, a.owner, { isActive: false });
      expect((await api.call('GET', '/restaurants/me/orders/live', staff)).status).toBe(401);
    });

    it('lets the platform admin work inside one named restaurant, and nobody else', async () => {
      const acting = { 'x-restaurant-id': a.id };
      const inside = await api.call('GET', '/restaurants/me', api.admin, undefined, acting);
      expect(inside.data.id).toBe(a.id);
      expect((await api.call('GET', '/restaurants/me', api.admin)).status).toBe(400);
      const spoofed = await api.call('GET', '/restaurants/me', b.owner, undefined, acting);
      expect(spoofed.code).toBe('TENANT_MISMATCH');
    });

    it('changes a password only with the old one', async () => {
      const change = (currentPassword: string) =>
        api.call('POST', '/auth/change-password', b.owner, {
          currentPassword,
          newPassword: 'new-password-1',
        });
      const login = (password: string) =>
        api.call('POST', '/auth/login', null, { email: b.ownerEmail, password });
      expect((await change('wrong-password')).status).toBe(422);
      expect((await change(b.ownerPassword)).status).toBe(200);
      expect((await login(b.ownerPassword)).status).toBe(401);
      expect((await login('new-password-1')).status).toBe(201);
    });
  });

  describe('tables and menu', () => {
    it('adds tables with a QR each, within the plan, and kills the QR on delete', async () => {
      const tables = '/restaurants/me/tables';
      const add = (names: string[]) => api.call('POST', tables, b.owner, { names, capacity: 4 });
      expect((await add(['table 1'])).status).toBe(409);
      expect((await add(['P1', 'P2', 'P3'])).code).toBe('PLAN_LIMIT_REACHED');
      const added = await add([' Patio 1 ']);
      expect(added.data).toMatchObject([{ tableName: 'Patio 1', capacity: 4, isActive: true }]);

      const [{ tableId, qr }] = added.data;
      const scan = () => api.call('GET', `/public/qr/${qr.token}`);
      expect((await scan()).status).toBe(200);
      await api.call('PATCH', `${tables}/${tableId}`, b.owner, { isActive: false });
      expect((await scan()).code).toBe('TABLE_INACTIVE');
      expect((await api.call('DELETE', `${tables}/${tableId}`, b.owner)).status).toBe(204);
      expect((await scan()).code).toBe('QR_REVOKED');
    });

    it('edits dishes and shows guests the result', async () => {
      const dish = await api.dish(b, {
        price: '120.50',
        dietaryType: 'veg',
        variantGroups: [
          {
            name: 'Size',
            minSelect: 1,
            maxSelect: 1,
            options: [
              { name: 'Half', price: '0' },
              { name: 'Full', price: '80' },
            ],
          },
        ],
      });
      expect(dish).toMatchObject({ price: '120.50', dietaryType: 'veg', isAvailable: true });

      const item = `/restaurants/me/menu/items/${dish.id}`;
      const [group] = dish.variantGroups;
      const [, full] = group.options;
      const { data: changed } = await api.call('PATCH', item, b.owner, {
        dietaryType: null,
        variantGroups: [{ ...group, options: [full, { name: 'Family', price: '200' }] }],
      });
      expect(changed.dietaryType).toBeNull();
      expect(changed.variantGroups[0]).toMatchObject({
        id: group.id,
        options: [{ id: full.id, name: 'Full' }, { name: 'Family' }],
      });

      const menu = await api.call('GET', `/public/qr/${b.token}/menu`);
      expect(menu.data.categories[0].items[0].variantGroups[0].options).toHaveLength(2);

      expect((await api.call('PATCH', item, b.owner, { price: '-5' })).status).toBe(400);
      const category = `/restaurants/me/menu/categories/${b.categoryId}`;
      expect((await api.call('DELETE', category, b.owner)).status).toBe(409);
      expect((await api.call('DELETE', item, b.owner)).status).toBe(204);
      expect((await api.call('GET', `/public/qr/${b.token}/menu`)).data.categories).toEqual([]);
    });

    it('stores real photos only', async () => {
      const upload = (body: Buffer) =>
        api.call('POST', '/restaurants/me/media', a.owner, body, { 'content-type': 'image/png' });
      const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
      const stored = await upload(png);
      expect(stored.status, stored.message).toBe(201);
      const photo = await api.app.inject({ method: 'GET', url: stored.data.url });
      expect(photo.headers['content-type']).toBe('image/png');
      expect(photo.rawPayload.equals(png)).toBe(true);
      expect((await upload(Buffer.from('<script>'))).status).toBe(422);
    });
  });

  describe('platform admin', () => {
    it('suspends and restores a restaurant', async () => {
      const set = (status: string) =>
        api.call('PATCH', `/admin/restaurants/${b.id}/subscription`, api.admin, { status });
      await set('SUSPENDED');
      expect((await api.call('GET', `/public/qr/${b.token}`)).code).toBe('RESTAURANT_INACTIVE');
      await set('ACTIVE');
      expect((await api.call('GET', `/public/qr/${b.token}`)).status).toBe(200);
    });

    it('issues access keys that work once, for one restaurant', async () => {
      const made = await api.call('POST', `/admin/restaurants/${b.id}/access-keys`, api.admin, {
        type: 'ACTIVATION',
        durationDays: 30,
      });
      const redeem = (venue: Venue) =>
        api.call('POST', '/restaurants/me/subscription/redeem-key', venue.owner, {
          key: made.data.key.toLowerCase(),
        });
      expect((await redeem(a)).status).toBe(422);
      const both = await Promise.all([redeem(b), redeem(b)]);
      expect(both.map(({ status }) => status).sort()).toEqual([200, 422]);

      const { data } = await api.call('GET', `/admin/restaurants/${b.id}`, api.admin);
      const days = (Date.parse(data.subscription.currentPeriodEnd) - Date.now()) / 86_400_000;
      expect(days).toBeCloseTo(30, 1);
      expect(JSON.stringify(data)).not.toMatch(/keyHash|passwordHash/);
    });

    it('lets admin, owner and staff switch QR codes off and on', async () => {
      const scan = async () => (await api.call('GET', `/public/qr/${b.token}`)).code ?? 'ok';
      const mine = '/restaurants/me/tables/qr-enabled';
      const admin = `/admin/restaurants/${b.id}/tables`;
      const made = await api.call('POST', '/restaurants/me/staff', b.owner, {
        email: `qr-${randomUUID()}@test.local`,
        firstName: 'Waiter',
      });
      const staff = (
        await api.call('POST', '/auth/login', null, {
          email: made.data.email,
          password: made.data.temporaryPassword,
        })
      ).data.accessToken;

      const { data: tables } = await api.call('GET', '/restaurants/me/tables', b.owner);
      const { tableId } = tables.find(({ qr }: { qr: { token: string } }) => qr.token === b.token);
      const off = await api.call('PUT', mine, staff, { enabled: false, tableIds: [tableId] });
      expect(off.data.filter((t: { qrEnabled: boolean }) => !t.qrEnabled)).toHaveLength(1);
      expect(await scan()).toBe('QR_OFF');
      await api.call('PUT', mine, b.owner, { enabled: true });
      expect(await scan()).toBe('ok'); // the same printed code works again
      await api.call('PUT', `${admin}/qr-enabled`, api.admin, { enabled: false });
      expect(await scan()).toBe('QR_OFF');

      // Another restaurant can neither reach these tables nor use the admin address.
      await api.call('PUT', mine, a.owner, { enabled: true, tableIds: [tableId] });
      expect(await scan()).toBe('QR_OFF');
      expect((await api.call('PUT', `${admin}/qr-enabled`, a.owner, { enabled: true })).status).toBe(403);
      await api.call('PUT', `${admin}/qr-enabled`, api.admin, { enabled: true });
      expect(await scan()).toBe('ok');
    });

    describe('licences', () => {
      const status = async (cookie: string) =>
        (await api.call('GET', '/licence', null, undefined, { cookie })).data;
      const tables = (cookie: string, owner = b.owner) =>
        api.call('GET', '/restaurants/me/tables', owner, undefined, { cookie });
      const makeKey = async (fields: object) =>
        (
          await api.call('POST', `/admin/restaurants/${b.id}/access-keys`, api.admin, {
            type: 'ACTIVATION',
            durationDays: 30,
            ...fields,
          })
        ).data.key;

      it('opens the software only on an unlocked computer, for that restaurant', async () => {
        expect((await tables('')).code).toBe('LICENCE_REQUIRED');
        expect((await tables('qriodine_device=made-up')).code).toBe('LICENCE_REQUIRED');
        expect((await status('')).state).toBe('none');
        expect((await api.activate('QRIO-AAAAA-AAAAA-AAAAA-AAAAA')).status).toBe(422);

        const pc = await api.activate(b.licenceKey.toLowerCase());
        expect(pc.data).toMatchObject({ state: 'ok', restaurant: 'Café Test & Co.' });
        expect((await tables(pc.cookie)).status).toBe(200);
        expect((await tables(pc.cookie, a.owner)).code).toBe('LICENCE_OTHER_RESTAURANT');
        // Asking again on the same computer takes no second place.
        expect((await api.activate(b.licenceKey, pc.cookie)).cookie).toBe('');

        const url = `/admin/restaurants/${b.id}`;
        const { data } = await api.call('GET', url, api.admin);
        expect(data.licensedDevices).toHaveLength(2);
        expect(JSON.stringify(data)).not.toMatch(/tokenHash/);
        const removed = `${url}/devices/${data.licensedDevices[0].id}`;
        expect((await api.call('DELETE', removed, b.owner)).status).toBe(403);
        expect((await api.call('DELETE', removed, api.admin)).status).toBe(204);
        expect((await tables(pc.cookie)).code).toBe('LICENCE_REQUIRED');
      });

      it('gives the last place to one computer only', async () => {
        const key = await makeKey({ maxDevices: 2 }); // one place is taken by the first computer
        const both = await Promise.all([api.activate(key), api.activate(key)]);
        expect(both.map((reply) => reply.status).sort()).not.toEqual([200, 200]);
        expect((await api.activate(key)).status).toBe(403);
        // A refused computer must not use up the key's days twice.
        const { data } = await api.call('GET', `/admin/restaurants/${b.id}`, api.admin);
        expect(data.licensedDevices).toHaveLength(2);
      });

      it('locks when the time is over, and a new key opens it again', async () => {
        const set = (fields: object) =>
          api.call('PATCH', `/admin/restaurants/${b.id}/subscription`, api.admin, fields);
        const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
        const cookie = api.deviceCookie(b.owner);

        await set({ status: 'ACTIVE', currentPeriodEnd: daysAgo(2) }); // within the days of grace
        expect((await status(cookie)).state).toBe('ok');
        await set({ currentPeriodEnd: daysAgo(4) });
        expect((await status(cookie)).state).toBe('ended');
        expect((await tables(cookie)).code).toBe('LICENCE_ENDED');
        expect((await api.call('GET', `/public/qr/${b.token}`)).code).toBe('RESTAURANT_INACTIVE');
        expect((await api.activate(b.licenceKey, cookie)).code).toBe('LICENCE_ENDED');

        const renewed = await api.activate(await makeKey({}), cookie);
        expect(renewed.data.state, renewed.message).toBe('ok');
        expect((Date.parse(renewed.data.endsAt) - Date.now()) / 86_400_000).toBeCloseTo(30, 1);
        expect((await tables(cookie)).status).toBe(200);

        await set({ status: 'SUSPENDED' });
        expect((await api.activate(await makeKey({}), cookie)).code).toBe('RESTAURANT_INACTIVE');
        await set({ status: 'ACTIVE' });
      });
    });

    it('creates nothing when the owner’s email is taken', async () => {
      const name = `Copy ${randomUUID()}`;
      const reply = await api.call('POST', '/admin/restaurants', api.admin, {
        name,
        planId: api.planId,
        tableCount: 1,
        owner: { email: a.ownerEmail, firstName: 'Copy' },
      });
      expect(reply.status).toBe(409);
      expect(await api.prisma.restaurant.count({ where: { name } })).toBe(0);
    });

    it('shows an overview and the activity log', async () => {
      const overview = await api.call('GET', '/admin/overview', api.admin);
      expect(overview.data.restaurants).toBeGreaterThanOrEqual(2);
      const { data } = await api.call('GET', `/admin/activity?restaurantId=${a.id}`, api.admin);
      const actions = data.map(({ action }: { action: string }) => action);
      expect(actions).toContain('admin.restaurant_created');
    });
  });
});
