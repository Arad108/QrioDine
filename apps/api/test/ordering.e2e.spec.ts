import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { line, ManagementApp, Reply, Venue } from './support/management-app';

const PHONE = '98765 43210';
const statuses = (replies: Reply[]) => replies.map(({ status }) => status).sort();

describe('Ordering, offers and payment (full API — QrioDine dev DB)', () => {
  const api = new ManagementApp();
  let a: Venue;
  let b: Venue;

  beforeAll(async () => {
    await api.start();
    a = await api.venue('Order Test A');
    b = await api.venue('Order Test B');
  }, 60_000);
  afterAll(() => api.stop(), 60_000);

  describe('orders', () => {
    it('prices the cart itself: options, add-ons and GST', async () => {
      const dish = await api.dish(a, {
        price: '99.99',
        variantGroups: [
          {
            name: 'Size',
            minSelect: 1,
            maxSelect: 1,
            options: [
              { name: 'Half', price: '0' },
              { name: 'Full', price: '50' },
            ],
          },
        ],
        addonGroups: [
          { name: 'Extras', minSelect: 0, maxSelect: 2, options: [{ name: 'Cheese', price: '20.01' }] },
        ],
      });
      const [half, full] = dish.variantGroups[0].options.map(({ id }: { id: string }) => id);
      const cheese = dish.addonGroups[0].options[0].id;
      await api.settings(a, { gstEnabled: true, gstPercentage: '5' });

      const placed = await api.order(a, [line(dish.id, 2, [full, cheese])], { note: 'Window side' });
      expect(placed.status, placed.message).toBe(201);
      // (99.99 + 50 + 20.01) × 2 = 340.00, plus 5% GST
      expect(placed.data).toMatchObject({
        subtotal: '340.00',
        tax: '17.00',
        total: '357.00',
        status: 'NEW',
        note: 'Window side',
        items: [{ choices: ['Full', 'Cheese'], quantity: 2 }],
      });
      expect(placed.data).not.toHaveProperty('customer');

      const wrongChoices = [[], [full, half], [full, randomUUID()]];
      for (const optionIds of wrongChoices) {
        expect((await api.quote(a, [line(dish.id, 1, optionIds)])).code).toBe('ITEM_UNAVAILABLE');
      }

      // A later price change leaves the old order alone.
      await api.call('PATCH', `/restaurants/me/menu/items/${dish.id}`, a.owner, { price: '500' });
      expect((await api.call('GET', `/public/orders/${placed.data.id}`)).data.total).toBe('357.00');
      await api.settings(a, { gstEnabled: false });
    });

    it('refuses prices sent by the browser and totals that changed', async () => {
      const dish = await api.dish(a);
      const place = (item: object) =>
        api.call('POST', `/public/qr/${a.token}/orders`, null, {
          items: [item],
          idempotencyKey: randomUUID(),
          expectedTotal: '1.00',
        });
      expect((await place(line(dish.id))).code).toBe('ORDER_TOTAL_CHANGED');
      expect((await place({ ...line(dish.id), price: '1' })).status).toBe(400);
    });

    it('creates one order when the same request arrives many times at once', async () => {
      const dish = await api.dish(a);
      const body = { items: [line(dish.id)], idempotencyKey: randomUUID(), expectedTotal: '100.00' };
      const send = (venue: Venue) => api.call('POST', `/public/qr/${venue.token}/orders`, null, body);
      const replies = await Promise.all(Array.from({ length: 6 }, () => send(a)));
      expect(statuses(replies)).toEqual(Array(6).fill(201));
      expect(new Set(replies.map(({ data }) => data.id)).size).toBe(1);
      expect((await send(b)).code).toBe('ORDER_DUPLICATE');
    });

    it('numbers orders per restaurant without gaps or clashes', async () => {
      const [dishA, dishB] = [await api.dish(a), await api.dish(b)];
      const five = (venue: Venue, id: string) =>
        Array.from({ length: 5 }, () => api.order(venue, [line(id)]));
      const placed = await Promise.all([...five(a, dishA.id), ...five(b, dishB.id)]);
      expect(statuses(placed)).toEqual(Array(10).fill(201));
      const numbers = placed.map(({ data }) => data.orderNumber);
      expect(new Set(numbers.slice(0, 5)).size).toBe(5);
      expect(numbers.slice(5).map((number) => number.slice(-4)).sort()).toEqual([
        '0001',
        '0002',
        '0003',
        '0004',
        '0005',
      ]);
    });

    it('follows the kitchen steps, and only those', async () => {
      const dish = await api.dish(a);
      const first = (await api.order(a, [line(dish.id)])).data.id;
      expect((await api.move(a, first, 'READY')).code).toBe('INVALID_ORDER_STATUS_TRANSITION');
      const race = await Promise.all([
        api.move(a, first, 'ACCEPTED'),
        api.move(a, first, 'REJECTED', 'Too busy'),
      ]);
      expect(race.filter(({ status }) => status === 200)).toHaveLength(1);

      const second = (await api.order(a, [line(dish.id)])).data.id;
      const rate = (rating: number) =>
        api.call('POST', `/public/orders/${second}/feedback`, null, { rating, comment: 'Good' });
      expect((await rate(5)).status).toBe(422); // not served yet
      for (const status of ['ACCEPTED', 'PREPARING', 'READY', 'SERVED']) {
        expect((await api.move(a, second, status)).data.status).toBe(status);
      }
      expect((await rate(4)).status).toBe(204);
      const { data: feedback } = await api.call('GET', '/restaurants/me/feedback', a.owner);
      expect(feedback).toMatchObject({ average: 4, count: 1 });
      expect((await api.move(a, second, 'CANCELLED', 'x')).status).toBe(422);
    });

    it('can switch ordering off, demand a phone number or accept by itself', async () => {
      const items = [line((await api.dish(a)).id)];
      await api.settings(a, { allowGuestOrdering: false });
      expect((await api.quote(a, items)).code).toBe('ORDERING_DISABLED');
      const { data } = await api.call('GET', `/public/qr/${a.token}`);
      expect(data.ordering.enabled).toBe(false);

      await api.settings(a, {
        allowGuestOrdering: true,
        requirePhoneForOrder: true,
        autoAcceptOrders: true,
      });
      expect((await api.order(a, items)).code).toBe('PHONE_REQUIRED');
      expect((await api.quote(a, items, { phone: '12345' })).status).toBe(422);
      expect((await api.order(a, items, { phone: '9811111111' })).data.status).toBe('ACCEPTED');
      await api.settings(a, { requirePhoneForOrder: false, autoAcceptOrders: false });
    });

    it('lets staff order for a table, without a QR code or a phone number', async () => {
      const dish = await api.dish(a);
      const member = await api.call('POST', '/restaurants/me/staff', a.owner, {
        email: `waiter-${randomUUID()}@test.qriodine.local`,
        firstName: 'Asha',
      });
      expect(member.status, member.message).toBe(201);
      const login = await api.call('POST', '/auth/login', null, {
        email: member.data.email,
        password: member.data.temporaryPassword,
      });
      const waiter = login.data.accessToken;
      const table = `/restaurants/me/tables/${a.tableId}`;
      // Guest rules do not apply to staff, and neither does a missing code.
      await api.settings(a, { allowGuestOrdering: false, requirePhoneForOrder: true });
      await api.call('POST', `${table}/revoke-qr`, a.owner);

      const items = [line(dish.id, 2)];
      const quote = await api.call('POST', `${table}/quote`, waiter, { items });
      expect(quote.data.total, quote.message).toBe('200.00');
      const body = { items, idempotencyKey: randomUUID(), expectedTotal: '200.00', note: 'No onion' };
      const send = (auth: string | null, url = table) =>
        api.call('POST', `${url}/orders`, auth, body);
      const placed = await Promise.all([send(waiter), send(waiter), send(waiter)]);
      expect(statuses(placed)).toEqual([201, 201, 201]);
      expect(new Set(placed.map(({ data }) => data.id)).size).toBe(1);
      expect(placed[0]?.data).toMatchObject({
        status: 'ACCEPTED',
        takenBy: 'Asha',
        total: '200.00',
        note: 'No onion',
        customer: null,
      });
      const { data: live } = await api.call('GET', '/restaurants/me/orders/live', a.owner);
      expect(live.map(({ id }: { id: string }) => id)).toContain(placed[0]?.data.id);

      // The guest's view never names staff.
      const seen = await api.call('GET', `/public/orders/${placed[0]?.data.id}`);
      expect(seen.data).not.toHaveProperty('takenBy');

      expect((await send(null)).status).toBe(401);
      expect((await send(b.owner)).status).toBe(404); // another restaurant's table
      const changed = { ...body, idempotencyKey: randomUUID(), expectedTotal: '1.00' };
      expect((await api.call('POST', `${table}/orders`, waiter, changed)).code).toBe(
        'ORDER_TOTAL_CHANGED',
      );

      await api.call('PATCH', table, a.owner, { isActive: false });
      expect((await send(waiter)).status).toBe(404);
      await api.call('PATCH', table, a.owner, { isActive: true });
      const suspend = (status: string) =>
        api.call('PATCH', `/admin/restaurants/${a.id}/subscription`, api.admin, { status });
      await suspend('SUSPENDED');
      expect((await api.call('POST', `${table}/quote`, waiter, { items })).code).toBe(
        'LICENCE_ENDED',
      );
      await suspend('TRIAL');

      await api.settings(a, { allowGuestOrdering: true, requirePhoneForOrder: false });
      const renewed = await api.call('POST', `${table}/regenerate-qr`, a.owner);
      a.token = renewed.data.qr.token;
    });

    it('streams changes to the right restaurant only', async () => {
      const [dishA, dishB] = [await api.dish(a), await api.dish(b)];
      await api.app.listen(0, '127.0.0.1');
      const { port } = api.app.getHttpServer().address() as { port: number };
      const abort = new AbortController();
      const response = await fetch(
        `http://127.0.0.1:${port}/api/v1/restaurants/me/orders/stream`,
        {
          headers: { authorization: `Bearer ${a.owner}`, cookie: api.deviceCookie(a.owner) },
          signal: abort.signal,
        },
      );
      expect(response.headers.get('content-type')).toContain('text/event-stream');

      await api.order(b, [line(dishB.id)]);
      const { data } = await api.order(a, [line(dishA.id)]);
      const reader = (response.body as ReadableStream<Uint8Array>).getReader();
      let text = '';
      while (!text.includes(data.id)) text += new TextDecoder().decode((await reader.read()).value);
      abort.abort();
      expect(text.match(/order\.created/g)).toHaveLength(1);
    });
  });

  describe('offers', () => {
    const makeOffer = (fields: object) =>
      api.call('POST', '/restaurants/me/offers', a.owner, {
        name: 'Offer',
        type: 'percentage',
        value: '10',
        applicableTo: 'all',
        customerEligibility: 'all',
        perCustomerLimit: 0,
        isActive: true,
        ...fields,
      });
    const removeOffer = ({ data }: Reply) =>
      api.call('DELETE', `/restaurants/me/offers/${data.id}`, a.owner);

    it('applies codes with limits, and gives the use back when the order is rejected', async () => {
      const items = [line((await api.dish(a, { price: '333.33' })).id)];
      const made = await makeOffer({ code: 'save10', perCustomerLimit: 1, usageLimit: 1 });
      expect(made.data.code).toBe('SAVE10');
      expect((await makeOffer({ code: 'SAVE10' })).status).toBe(409);

      const tryCode = async (couponCode: string, phone?: string) =>
        (await api.quote(a, items, { couponCode, phone })).code ?? 'ok';
      expect(await tryCode('WRONG')).toBe('COUPON_INVALID');
      expect(await tryCode('save10')).toBe('PHONE_REQUIRED');

      const placed = await api.order(a, items, { couponCode: 'save10', phone: PHONE });
      expect(placed.data).toMatchObject({
        subtotal: '333.33',
        discount: '33.33',
        total: '300.00',
        couponCode: 'SAVE10',
      });
      expect(await tryCode('SAVE10', '9822222222')).toBe('COUPON_USAGE_LIMIT_REACHED');

      expect((await api.move(a, placed.data.id, 'REJECTED')).status).toBe(422); // no reason given
      const rejected = await api.move(a, placed.data.id, 'REJECTED', 'Kitchen closed');
      expect(rejected.data).toMatchObject({
        reason: 'Kitchen closed',
        payment: { status: 'NOT_REQUIRED' },
      });
      expect(await tryCode('SAVE10', PHONE)).toBe('ok');
      await removeOffer(made);
      expect(await tryCode('SAVE10', PHONE)).toBe('COUPON_INVALID');
    });

    it('never oversells a limited offer', async () => {
      const items = [line((await api.dish(a)).id)];
      const made = await makeOffer({ code: 'LAST1', usageLimit: 1 });
      const tries = await Promise.all(
        Array.from({ length: 5 }, () =>
          api.call('POST', `/public/qr/${a.token}/orders`, null, {
            items,
            couponCode: 'LAST1',
            expectedTotal: '90.00',
            idempotencyKey: randomUUID(),
          }),
        ),
      );
      expect(tries.filter(({ status }) => status === 201)).toHaveLength(1);
      await removeOffer(made);
    });

    it('picks the best automatic offer for the right dishes', async () => {
      const [cheap, special] = [await api.dish(a), await api.dish(a, { price: '200' })];
      const small = await makeOffer({ value: '5' });
      const big = await makeOffer({
        type: 'flat',
        value: '50',
        applicableTo: 'item',
        itemIds: [special.id],
      });
      const discount = async (id: string) =>
        (await api.quote(a, [line(id)])).data.discount?.amount ?? null;
      expect(await discount(cheap.id)).toBe('5.00');
      expect(await discount(special.id)).toBe('50.00');
      await removeOffer(small);
      await removeOffer(big);
      expect(await discount(special.id)).toBeNull();
    });
  });

  describe('money and points', () => {
    const refund = (id: string) =>
      api.call('POST', `/restaurants/me/orders/${id}/refund`, a.owner);
    const points = async () => {
      const { data } = await api.call('GET', '/restaurants/me/customers?search=98765', a.owner);
      return data[0]?.loyaltyAccount?.pointsBalance ?? 0;
    };

    it('earns on payment, spends on a reward, and undoes both', async () => {
      await api.call('PUT', '/restaurants/me/loyalty/config', a.owner, {
        isEnabled: true,
        earnPointsPerAmount: '1',
        earnAmountDivisor: '10',
        minOrderAmountToEarn: '0',
      });
      const items = [line((await api.dish(a, { price: '255' })).id)];
      const first = (await api.order(a, items, { phone: PHONE })).data.id;
      expect(await points()).toBe(0);
      expect(statuses(await Promise.all([api.payCash(a, first), api.payCash(a, first)]))).toEqual([
        200, 409,
      ]);
      expect(await points()).toBe(25);

      const reward = await api.call('POST', '/restaurants/me/loyalty/rewards', a.owner, {
        name: '55 off',
        pointsRequired: 10,
        rewardType: 'flat_discount',
        rewardValue: '55',
        isActive: true,
      });
      const second = (await api.order(a, items, { phone: PHONE })).data.id;
      const redeem = () =>
        api.call('POST', `/restaurants/me/orders/${second}/reward`, a.owner, {
          rewardId: reward.data.id,
        });
      expect(statuses(await Promise.all([redeem(), redeem()]))).toEqual([200, 409]);
      expect((await api.call('GET', `/public/orders/${second}`)).data.total).toBe('200.00');
      expect(await points()).toBe(15);

      await api.move(a, second, 'CANCELLED', 'Guest left');
      expect(await points()).toBe(25);

      expect((await api.move(a, first, 'REJECTED', 'x')).code).toBe('ORDER_ALREADY_PAID');
      expect(statuses(await Promise.all([refund(first), refund(first)]))).toEqual([200, 409]);
      expect(await points()).toBe(0);
    });

    it('takes an online payment only on Razorpay’s word', async () => {
      const saved = await api.settings(a, {
        razorpayKeyId: 'rzp_test_abc',
        razorpayKeySecret: 'top-secret',
      });
      expect(saved.data.settings.hasRazorpaySecret).toBe(true);
      expect(JSON.stringify(saved.data)).not.toMatch(/top-secret|Encrypted/);

      const dish = await api.dish(a, { price: '149.50' });
      const { data: placed } = await api.order(a, [line(dish.id)]);
      expect(placed.canPayOnline).toBe(true);
      const start = () => api.call('POST', `/public/orders/${placed.id}/pay`);
      const started = await start();
      expect(started.data).toMatchObject({ keyId: 'rzp_test_abc', amount: 14950 });
      expect((await start()).data.gatewayOrderId).toBe(started.data.gatewayOrderId);

      const isPaid = async () =>
        (await api.call('POST', `/public/orders/${placed.id}/pay/check`)).data.paid;
      expect(await isPaid()).toBe(false);
      api.razorpay.attempts = [{ id: 'pay_low', status: 'captured', amount: 100 }];
      expect(await isPaid()).toBe(false);

      // The guest paid but never came back to the page: staff find out before taking cash.
      api.razorpay.attempts = [{ id: 'pay_ok', status: 'authorized', amount: 14950 }];
      expect((await api.payCash(a, placed.id)).code).toBe('ORDER_ALREADY_PAID');
      expect(await isPaid()).toBe(true);
      expect((await api.call('GET', `/public/orders/${placed.id}`)).data).toMatchObject({
        payment: { status: 'SUCCESS', method: 'razorpay' },
        canPayOnline: false,
      });

      expect((await refund(placed.id)).data.payment.status).toBe('REFUNDED');
      expect(api.razorpay.refunds).toEqual([{ paymentId: 'pay_ok', amount: 14950 }]);
    });

    it('reports sales on the restaurant’s own calendar', async () => {
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
      const report = async () =>
        (await api.call('GET', `/restaurants/me/reports?from=${today}&to=${today}`, a.owner)).data;
      const before = await report();
      const { data } = await api.order(a, [line((await api.dish(a, { price: '1000' })).id, 3)]);
      await api.payCash(a, data.id);
      const after = await report();
      expect(after.totals.orders - before.totals.orders).toBe(1);
      expect(Number(after.totals.sales) - Number(before.totals.sales)).toBeCloseTo(3000);
      expect(Number(after.totals.collected) - Number(before.totals.collected)).toBeCloseTo(3000);
      expect(after.days).toHaveLength(1);
      const long = '/restaurants/me/reports?from=2020-01-01&to=2026-01-01';
      expect((await api.call('GET', long, a.owner)).status).toBe(422);
    });
  });
});
