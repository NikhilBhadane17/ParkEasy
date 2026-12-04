import assert from 'node:assert/strict';
import fs from 'node:fs';
import { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createApp, AppContext } from '../../src/app.ts';
import { config } from '../../src/config/env.ts';
import { signHmacHex } from '../../src/utils/crypto.ts';

process.env.NODE_ENV = 'test';

interface TestHarness {
  ctx: AppContext;
  baseUrl: string;
  cleanup: () => Promise<void>;
}

async function createTestHarness(): Promise<TestHarness> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'parkease-test-'));
  const dbPath = path.join(tmpDir, 'test.sqlite');
  const ctx = createApp({ sqlitePath: dbPath, seed: true });
  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = ctx.app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;

  return {
    ctx,
    baseUrl,
    cleanup: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      ctx.db.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    },
  };
}

async function api(
  baseUrl: string,
  method: string,
  endpoint: string,
  options?: { token?: string; cookie?: string; body?: unknown; headers?: Record<string, string> }
) {
  const res = await fetch(`${baseUrl}${endpoint}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(options?.token ? { Authorization: `Bearer ${options.token}` } : {}),
      ...(options?.cookie ? { Cookie: options.cookie } : {}),
      ...(options?.headers || {}),
    },
    ...(options?.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  const setCookie = res.headers.get('set-cookie');
  return { status: res.status, json, setCookie };
}

async function loginAs(baseUrl: string, email: string, password = 'parkease123') {
  const res = await api(baseUrl, 'POST', '/auth/login', { body: { email, password } });
  assert.equal(res.status, 200);
  const cookie = res.setCookie?.split(';')[0] || '';
  return {
    token: res.json.data.accessToken as string,
    user: res.json.data.user,
    cookie,
  };
}

function getSafeWindowTomorrow(): { arrivalIso: string; departureIso: string } {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(10, 0, 0, 0);
  const end = new Date(d.getTime() + 2 * 60 * 60 * 1000);
  return { arrivalIso: d.toISOString(), departureIso: end.toISOString() };
}

test('health, auth lifecycle, refresh rotation with reuse detection, and password reset', async () => {
  const h = await createTestHarness();
  try {
    const health = await api(h.baseUrl, 'GET', '/health');
    assert.equal(health.status, 200);
    assert.equal(health.json.data.status, 'ok');

    // Register new customer
    const reg = await api(h.baseUrl, 'POST', '/auth/register', {
      body: {
        name: 'Riya Sharma',
        email: 'riya@example.in',
        phone: '+91 98450 99887',
        password: 'password123',
      },
    });
    assert.equal(reg.status, 201);
    const cookie1 = reg.setCookie?.split(';')[0] || '';
    assert.ok(cookie1.includes('parkease_refresh='));

    // Duplicate email -> 409
    const dup = await api(h.baseUrl, 'POST', '/auth/register', {
      body: {
        name: 'Riya Duplicate',
        email: 'riya@example.in',
        phone: '+91 98450 99887',
        password: 'password123',
      },
    });
    assert.equal(dup.status, 409);

    // Refresh rotation
    const ref1 = await api(h.baseUrl, 'POST', '/auth/refresh', { cookie: cookie1 });
    assert.equal(ref1.status, 200);
    const cookie2 = ref1.setCookie?.split(';')[0] || '';
    assert.notEqual(cookie1, cookie2);

    // Reusing old refresh token triggers family revocation
    const reuse = await api(h.baseUrl, 'POST', '/auth/refresh', { cookie: cookie1 });
    assert.equal(reuse.status, 401);
    const afterReuse = await api(h.baseUrl, 'POST', '/auth/refresh', { cookie: cookie2 });
    assert.equal(afterReuse.status, 401);

    // Password reset
    const forgot = await api(h.baseUrl, 'POST', '/auth/forgot-password', {
      body: { email: 'riya@example.in' },
    });
    assert.equal(forgot.status, 200);
    const resetToken = forgot.json.data.resetToken as string;
    assert.ok(resetToken);

    const reset = await api(h.baseUrl, 'POST', '/auth/reset-password', {
      body: { token: resetToken, newPassword: 'newPassword123' },
    });
    assert.equal(reset.status, 200);

    // Single-use token rejected on replay
    const resetReplay = await api(h.baseUrl, 'POST', '/auth/reset-password', {
      body: { token: resetToken, newPassword: 'newPassword999' },
    });
    assert.equal(resetReplay.status, 400);

    // Login with new password works
    const logged = await loginAs(h.baseUrl, 'riya@example.in', 'newPassword123');
    assert.equal(logged.user.email, 'riya@example.in');
  } finally {
    await h.cleanup();
  }
});

test('RBAC and strict multi-tenant + customer isolation', async () => {
  const h = await createTestHarness();
  try {
    // Public discovery never exposes pending listings
    const pub = await api(h.baseUrl, 'GET', '/listings');
    assert.equal(pub.status, 200);
    const ids = (pub.json.data.listings as { id: string }[]).map((l) => l.id);
    assert.equal(ids.includes('lst_12th_main_pending'), false);
    assert.equal(ids.includes('lst_100ft_plaza'), true);

    // Unauthenticated blocked
    const unauth = await api(h.baseUrl, 'GET', '/bookings');
    assert.equal(unauth.status, 401);

    const customer = await loginAs(h.baseUrl, 'arjun.mehta@example.in');
    const provider1 = await loginAs(h.baseUrl, 'ops@metroplaza.in'); // prov_metro_plaza
    const provider2 = await loginAs(h.baseUrl, 'dispatch@blrmobility.in'); // prov_central_hub

    // Customer cannot access provider or admin routes
    assert.equal((await api(h.baseUrl, 'GET', '/provider/listings', { token: customer.token })).status, 403);
    assert.equal((await api(h.baseUrl, 'GET', '/admin/overview', { token: customer.token })).status, 403);

    // Provider cannot access admin routes
    assert.equal((await api(h.baseUrl, 'GET', '/admin/overview', { token: provider1.token })).status, 403);

    // Provider 1 cannot modify Provider 2's listing (returns 404, no existence leak)
    const crossEdit = await api(h.baseUrl, 'PATCH', '/provider/listings/lst_domlur_hub', {
      token: provider1.token,
      body: { pricePerHourInr: 999 },
    });
    assert.equal(crossEdit.status, 404);

    // Provider 1 cannot update Provider 2's booking
    const crossBooking = await api(h.baseUrl, 'PATCH', '/provider/bookings/bk_8410/status', {
      token: provider1.token,
      body: { status: 'completed' },
    });
    assert.equal(crossBooking.status, 404);

    // Provider 2 cannot delete Provider 1's availability block
    const crossBlock = await api(h.baseUrl, 'DELETE', '/provider/blocks/blk_1', {
      token: provider2.token,
    });
    assert.equal(crossBlock.status, 404);

    // Customer 1 cannot read Customer 2's booking
    const crossCustBooking = await api(h.baseUrl, 'GET', '/bookings/bk_8499', {
      token: customer.token,
    });
    assert.equal(crossCustBooking.status, 404);
  } finally {
    await h.cleanup();
  }
});

test('concurrency gate (capacity=1), idempotency, payment webhook dedupe, and hold expiry', async () => {
  const h = await createTestHarness();
  try {
    const provider = await loginAs(h.baseUrl, 'ops@metroplaza.in');
    const admin = await loginAs(h.baseUrl, 'kavya.admin@parkease.in');
    const customer1 = await loginAs(h.baseUrl, 'arjun.mehta@example.in');
    const customer2 = await loginAs(h.baseUrl, 'priya.s@example.in');

    // Provider creates a 1-bay listing -> starts pending_review
    const created = await api(h.baseUrl, 'POST', '/provider/listings', {
      token: provider.token,
      body: {
        name: 'Single Bay Concurrency Test Lot',
        area: 'Indiranagar',
        address: '10, 100ft Rd, Indiranagar, Bengaluru',
        totalCapacity: 1,
        pricePerHourInr: 70,
        openHour: 6,
        closeHour: 22,
        openLabel: '6:00 AM – 10:00 PM',
        supportedVehicles: ['sedan'],
        accessInstructions: 'Show booking ref at gate 1',
      },
    });
    assert.equal(created.status, 201);
    const listingId = created.json.data.listing.id as string;
    assert.equal(created.json.data.listing.approvalStatus, 'pending_review');

    // Admin approves listing (creates audit log)
    const approved = await api(h.baseUrl, 'POST', `/admin/listings/${listingId}/review`, {
      token: admin.token,
      body: { decision: 'approved', reason: 'Verified single bay test lot' },
    });
    assert.equal(approved.status, 200);

    const win = getSafeWindowTomorrow();

    // Fire 5 concurrent hold requests for the final 1 space
    const concurrentResults = await Promise.all([
      api(h.baseUrl, 'POST', '/bookings/holds', {
        token: customer1.token,
        body: { listingId, ...win, vehicleType: 'sedan', idempotencyKey: 'race_1' },
      }),
      api(h.baseUrl, 'POST', '/bookings/holds', {
        token: customer2.token,
        body: { listingId, ...win, vehicleType: 'sedan', idempotencyKey: 'race_2' },
      }),
      api(h.baseUrl, 'POST', '/bookings/holds', {
        token: customer1.token,
        body: { listingId, ...win, vehicleType: 'sedan', idempotencyKey: 'race_3' },
      }),
      api(h.baseUrl, 'POST', '/bookings/holds', {
        token: customer2.token,
        body: { listingId, ...win, vehicleType: 'sedan', idempotencyKey: 'race_4' },
      }),
      api(h.baseUrl, 'POST', '/bookings/holds', {
        token: customer1.token,
        body: { listingId, ...win, vehicleType: 'sedan', idempotencyKey: 'race_5' },
      }),
    ]);

    const successes = concurrentResults.filter((r) => r.status === 201);
    const conflicts = concurrentResults.filter((r) => r.status === 409);
    assert.equal(successes.length, 1, 'Exactly one concurrent request may hold the final space');
    assert.equal(conflicts.length, 4, 'All losing concurrent requests must get 409');

    const winningHold = successes[0].json.data.booking;
    const winnerToken =
      winningHold.customerId === customer1.user.id ? customer1.token : customer2.token;
    const winnerIdemKey = winningHold.idempotencyKey;

    // Idempotent replay returns 200 with same booking
    const replay = await api(h.baseUrl, 'POST', '/bookings/holds', {
      token: winnerToken,
      body: { listingId, ...win, vehicleType: 'sedan', idempotencyKey: winnerIdemKey },
    });
    assert.equal(replay.status, 200);
    assert.equal(replay.json.data.booking.id, winningHold.id);
    assert.equal(replay.json.data.replayed, true);

    // Checkout in gateway_pending mode -> booking remains payment_pending (not confirmed)
    const pendingPay = await api(h.baseUrl, 'POST', '/payments/checkout', {
      token: winnerToken,
      body: {
        bookingId: winningHold.id,
        vehicleReg: 'KA 03 MG 4821',
        paymentMethod: 'upi',
        acceptedPolicy: true,
        gatewayMode: 'gateway_pending',
      },
    });
    assert.equal(pendingPay.status, 200);
    assert.equal(pendingPay.json.data.booking.status, 'payment_pending');

    // Unsigned webhook rejected
    const badWh = await api(h.baseUrl, 'POST', '/webhooks/payments', {
      body: { eventId: 'evt_bad', bookingId: winningHold.id, status: 'paid' },
    });
    assert.equal(badWh.status, 401);

    // Signed webhook confirms booking
    const whPayload = JSON.stringify({
      eventId: 'evt_confirm_1',
      bookingId: winningHold.id,
      paymentReference: 'PAY-UPI-WH-001',
      status: 'paid',
    });
    const sig = signHmacHex(whPayload, config.paymentWebhookSecret);
    const wh1 = await fetch(`${h.baseUrl}/webhooks/payments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-parkease-signature': sig,
      },
      body: whPayload,
    });
    assert.equal(wh1.status, 200);
    const wh1Json = (await wh1.json()) as { data: { bookingStatus: string } };
    assert.equal(wh1Json.data.bookingStatus, 'confirmed');

    // Duplicate webhook eventId is idempotently ignored
    const wh2 = await fetch(`${h.baseUrl}/webhooks/payments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-parkease-signature': sig,
      },
      body: whPayload,
    });
    assert.equal(wh2.status, 200);
    const wh2Json = (await wh2.json()) as { data: { deduped: boolean } };
    assert.equal(wh2Json.data.deduped, true);

    // Provider cannot drop capacity below committed bookings
    const capDrop = await api(h.baseUrl, 'PATCH', `/provider/listings/${listingId}`, {
      token: provider.token,
      body: { totalCapacity: 0 },
    });
    assert.equal(capDrop.status, 400);

    // Cancel eligible booking -> refunded & frees capacity
    const cancelled = await api(h.baseUrl, 'POST', `/bookings/${winningHold.id}/cancel`, {
      token: winnerToken,
      body: { reason: 'Plans changed' },
    });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.json.data.booking.status, 'cancelled');
    assert.equal(cancelled.json.data.booking.paymentStatus, 'refunded');

    // Now customer2 can hold the freed space, and worker sweep expires it once past TTL
    const nextHold = await api(h.baseUrl, 'POST', '/bookings/holds', {
      token: customer2.token,
      body: { listingId, ...win, vehicleType: 'sedan', idempotencyKey: 'after_cancel' },
    });
    assert.equal(nextHold.status, 201);
    const futureIso = new Date(Date.now() + 20 * 60 * 1000).toISOString();
    const swept = h.ctx.workerJobs.sweepExpiredHolds(futureIso);
    assert.equal(swept, 1);

    const afterSweep = await api(h.baseUrl, 'GET', `/bookings/${nextHold.json.data.booking.id}`, {
      token: customer2.token,
    });
    assert.equal(afterSweep.json.data.booking.status, 'expired');
  } finally {
    await h.cleanup();
  }
});

test('admin cross-tenant search, reconciliation, suspension, and audit trail', async () => {
  const h = await createTestHarness();
  try {
    const admin = await loginAs(h.baseUrl, 'kavya.admin@parkease.in');
    const customer = await loginAs(h.baseUrl, 'arjun.mehta@example.in');

    // Admin cross-tenant search
    const search = await api(h.baseUrl, 'GET', '/admin/search?q=PK-2026-8410', {
      token: admin.token,
    });
    assert.equal(search.status, 200);
    assert.equal(search.json.data.bookings.length, 1);

    // Admin reconciles PK-2026-8410
    const rec = await api(h.baseUrl, 'POST', '/admin/bookings/bk_8410/reconcile', {
      token: admin.token,
      body: { action: 'confirm', reason: 'Verified bay availability with Domlur booth' },
    });
    assert.equal(rec.status, 200);
    assert.equal(rec.json.data.booking.status, 'confirmed');

    // Admin suspends customer -> existing token immediately rejected
    const susp = await api(h.baseUrl, 'POST', '/admin/users/usr_cust_1/suspension', {
      token: admin.token,
      body: { suspend: true, reason: 'Abuse check' },
    });
    assert.equal(susp.status, 200);
    const blocked = await api(h.baseUrl, 'GET', '/bookings', { token: customer.token });
    assert.equal(blocked.status, 401);

    // Audit trail recorded all actions
    const audits = await api(h.baseUrl, 'GET', '/admin/audit-events', { token: admin.token });
    assert.equal(audits.status, 200);
    const actions = (audits.json.data.auditEvents as { action: string }[]).map((e) => e.action);
    assert.ok(actions.includes('booking.reconciled_confirmed'));
    assert.ok(actions.includes('user.suspended'));
    assert.ok(actions.includes('admin.cross_tenant_search'));
  } finally {
    await h.cleanup();
  }
});

test('validation errors, NoSQL key sanitization, paid_conflict, provider check-in, support & reviews', async () => {
  const h = await createTestHarness();
  try {
    const customer = await loginAs(h.baseUrl, 'arjun.mehta@example.in');
    const provider = await loginAs(h.baseUrl, 'ops@metroplaza.in');
    const admin = await loginAs(h.baseUrl, 'kavya.admin@parkease.in');

    // Invalid vehicle registration -> 400 with field error
    const badVeh = await api(h.baseUrl, 'POST', '/vehicles', {
      token: customer.token,
      body: { type: 'sedan', registrationNumber: 'BAD-REG', nickname: 'Test' },
    });
    assert.equal(badVeh.status, 400);
    assert.equal(badVeh.json.code, 'VALIDATION_ERROR');

    // NoSQL operator key stripped safely on login
    const nosqlLogin = await api(h.baseUrl, 'POST', '/auth/login', {
      body: { email: { $gt: '' }, password: 'x' },
    });
    assert.equal(nosqlLogin.status, 400);

    // Outside operating hours -> 422
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(2, 0, 0, 0);
    const endEarly = new Date(d.getTime() + 2 * 60 * 60 * 1000);
    const earlyHold = await api(h.baseUrl, 'POST', '/bookings/holds', {
      token: customer.token,
      body: {
        listingId: 'lst_100ft_plaza',
        arrivalIso: d.toISOString(),
        departureIso: endEarly.toISOString(),
        vehicleType: 'sedan',
      },
    });
    assert.equal(earlyHold.status, 422);

    // Hold -> paid_conflict -> reconciliation_required
    const win = getSafeWindowTomorrow();
    const hold = await api(h.baseUrl, 'POST', '/bookings/holds', {
      token: customer.token,
      body: { listingId: 'lst_100ft_plaza', ...win, vehicleType: 'sedan', idempotencyKey: 'conflict_test' },
    });
    assert.equal(hold.status, 201);
    const payConflict = await api(h.baseUrl, 'POST', '/payments/checkout', {
      token: customer.token,
      body: {
        bookingId: hold.json.data.booking.id,
        vehicleReg: 'KA 03 MG 4821',
        paymentMethod: 'upi',
        acceptedPolicy: true,
        gatewayMode: 'paid_conflict',
      },
    });
    assert.equal(payConflict.status, 200);
    assert.equal(payConflict.json.data.booking.status, 'reconciliation_required');
    assert.equal(payConflict.json.data.booking.paymentStatus, 'paid');

    // Provider check-in + completion on confirmed booking bk_8492
    const checkin = await api(h.baseUrl, 'PATCH', '/provider/bookings/bk_8492/status', {
      token: provider.token,
      body: { status: 'in_progress' },
    });
    assert.equal(checkin.status, 200);
    assert.equal(checkin.json.data.booking.status, 'in_progress');

    const complete = await api(h.baseUrl, 'PATCH', '/provider/bookings/bk_8492/status', {
      token: provider.token,
      body: { status: 'completed' },
    });
    assert.equal(complete.status, 200);
    assert.equal(complete.json.data.booking.status, 'completed');

    // Customer reviews completed booking
    const rev = await api(h.baseUrl, 'POST', '/listings/lst_100ft_plaza/reviews', {
      token: customer.token,
      body: { bookingId: 'bk_8492', rating: 5, comment: 'Fast entry and clear signage.' },
    });
    assert.equal(rev.status, 201);

    // Customer submits support case, admin resolves it
    const sc = await api(h.baseUrl, 'POST', '/support-cases', {
      token: customer.token,
      body: {
        bookingReference: hold.json.data.booking.reference,
        listingId: 'lst_100ft_plaza',
        category: 'payment_dispute',
        message: 'Paid via UPI during conflict test, please confirm slot.',
      },
    });
    assert.equal(sc.status, 201);
    const resolved = await api(h.baseUrl, 'POST', `/admin/support-cases/${sc.json.data.supportCase.id}/resolve`, {
      token: admin.token,
      body: { notes: 'Verified payment and confirmed bay.' },
    });
    assert.equal(resolved.status, 200);
    assert.equal(resolved.json.data.supportCase.status, 'resolved');
  } finally {
    await h.cleanup();
  }
});
