import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

process.env.DB_PATH = ':memory:';
process.env.AUTH_PASSWORD = 'user-pw';
process.env.ADMIN_PASSWORD = 'admin-pw';
process.env.SESSION_SECRET = 'test';

const { default: app } = await import('../src/app.js');

let server;
let base;
let user;
let admin;

async function login(password) {
  const res = await fetch(`${base}/login`, { method: 'POST', redirect: 'manual', body: new URLSearchParams({ password }) });
  return res.headers.get('set-cookie')?.split(';')[0];
}

async function request(cookie, method, path, body) {
  const res = await fetch(base + path, {
    method,
    headers: { cookie: cookie ?? '', 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
}

async function createBill() {
  const { data } = await request(user, 'POST', '/api/tricounts', { title: 'Trip', members: ['Anna', 'Ben', 'Cem'] });
  const path = `/api/tricounts/${data.id}`;
  const members = (await request(user, 'GET', path)).data.members.map((m) => m.id);
  return { path, members };
}

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  [user, admin] = [await login('user-pw'), await login('admin-pw')];
});

after(() => server.close());

test('requires a valid login', async () => {
  assert.equal(await login('wrong'), undefined);
  assert.equal((await request(null, 'GET', '/api/me')).status, 401);
  assert.equal((await request('dc_session=99999999999999.admin.forged', 'GET', '/api/me')).status, 401);
  assert.equal((await request(user, 'GET', '/api/me')).data.role, 'user');
  assert.equal((await request(admin, 'GET', '/api/me')).data.role, 'admin');
});

test('splits, settles and closes a bill', async () => {
  const { path, members: [anna, ben, cem] } = await createBill();
  const expense = { description: 'Food', amount: '10,00', paid_by: anna, spent_on: '2026-01-02' };
  let { data } = await request(user, 'POST', `${path}/expenses`, expense);
  assert.deepEqual(data.balances, { [anna]: 666, [ben]: -333, [cem]: -333 });
  assert.equal((await request(user, 'POST', `${path}/close`)).status, 409);

  for (const { from, to } of data.settlements) {
    ({ data } = await request(user, 'POST', `${path}/payments`, { from, to, amount: '3,33' }));
  }
  assert.deepEqual(data.settlements, []);
  assert.equal((await request(user, 'POST', `${path}/close`)).status, 200);
  assert.equal((await request(user, 'POST', `${path}/expenses`, expense)).status, 409);
});

test('rejects invalid expenses', async () => {
  const { path, members: [anna] } = await createBill();
  const valid = { description: 'Food', amount: '10', paid_by: anna, spent_on: '2026-01-02' };
  const invalid = [
    { description: ' ' }, { amount: '1.234' }, { amount: '-5' }, { amount: '0,00' },
    { paid_by: 'nobody' }, { spent_on: '2026-02-31' }, { split_among: [] },
    { shares: [{ member_id: anna, amount: 5 }, { member_id: anna, amount: 5 }] },
  ];
  for (const change of invalid) {
    const { status } = await request(user, 'POST', `${path}/expenses`, { ...valid, ...change });
    assert.equal(status, 400, JSON.stringify(change));
  }
});

test('locking blocks expenses and is admin only', async () => {
  const { path, members: [anna] } = await createBill();
  assert.equal((await request(user, 'POST', `${path}/lock-expenses`)).status, 403);
  assert.equal((await request(admin, 'POST', `${path}/lock-expenses`)).status, 200);
  const expense = { description: 'Food', amount: 1, paid_by: anna };
  assert.equal((await request(user, 'POST', `${path}/expenses`, expense)).status, 409);
});
