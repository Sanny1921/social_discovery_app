import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import { cp, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomBytes, randomUUID } from 'node:crypto';
import express from 'express';

const requireClient = createRequire(new URL('../../client/package.json', import.meta.url));
const { io: connect } = requireClient('socket.io-client');

test('private chat, meetup authorization, retries and block persistence', async (t) => {
  const tmp = await mkdtemp(join(os.tmpdir(), 'vibematch-chat-tests-'));
  await writeFile(join(tmp, 'package.json'), '{"type":"module"}');
  await symlink(fileURLToPath(new URL('../node_modules', import.meta.url)), join(tmp, 'node_modules'), 'dir');
  await cp(fileURLToPath(new URL('../dist', import.meta.url)), join(tmp, 'dist'), { recursive: true });
  // Also respect the configurable database location on deployments that provide it.
  process.env.VIBEMATCH_DB_PATH = join(tmp, 'data', 'vibematch.db');
  process.env.JWT_SECRET = randomBytes(48).toString('hex');
  process.env.SUPABASE_URL = '';
  process.env.SUPABASE_ANON_KEY = '';
  process.env.SUPABASE_SERVICE_ROLE_KEY = '';
  const load = (file) => import(pathToFileURL(join(tmp, 'dist', file)));
  const [{ default: matches }, { initSocketIO }, { db }, { generateToken }, { sqlite }] = await Promise.all([
    load('routes/matches.routes.js'), load('socket/index.js'), load('db/store.js'),
    load('middleware/auth.js'), load('db/sqlite.js'),
  ]);
  const app = express();
  app.use(express.json());
  app.use('/matches', matches);
  const server = http.createServer(app);
  const sockets = initSocketIO(server, 'https://app.example.test');
  const clients = [];
  t.after(async () => {
    clients.forEach((client) => client.disconnect());
    await new Promise((resolve) => sockets.close(resolve));
    sqlite.close();
    await rm(tmp, { recursive: true, force: true });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;

  async function provision(name) {
    const id = randomUUID();
    const now = new Date().toISOString();
    await db.createUser({
      id, name, email: name.toLowerCase() + '@example.test', phone: null,
      passwordHash: 'synthetic-test-account', dateOfBirth: '1999-06-20', gender: 'Woman',
      avatar: '', photos: ['https://example.test/qa-a.jpg', 'https://example.test/qa-b.jpg'], interests: ['Music', 'Books', 'Movies'], intents: ['Friendship'],
      isVerified: false, phoneVerified: false, twoFactorEnabled: false, accountStatus: 'active',
      createdAt: now, updatedAt: now, location: { name: 'Patna', latitude: 25.59, longitude: 85.13 },
    });
    const columns = sqlite.prepare('PRAGMA table_info(users)').all();
    if (columns.some((column) => column.name === 'onboarding_finished_at')) {
      sqlite.prepare('UPDATE users SET onboarding_finished_at = ? WHERE id = ?').run(now, id);
    }
    db.setUserLocation(id, 'Patna QA', 25.5941, 85.1376, 'manual');
    return { id, token: generateToken(id) };
  }

  const [a, b, c] = await Promise.all(['Alice', 'Bob', 'Carol'].map(provision));
  const match = db.createMatch(a.id, b.id, 'Music');
  const request = async (method, path, user, body) => {
    const headers = { ...(user ? { Authorization: 'Bearer ' + user.token } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}) };
    const res = await fetch(base + '/matches' + path, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: res.status, body: await res.json() };
  };
  const msgPath = '/' + match.id + '/messages';
  assert.equal((await request('GET', msgPath)).status, 401);
  assert.equal((await request('GET', msgPath, c)).status, 403);
  assert.equal((await request('GET', msgPath, a)).status, 200);

  const socket = async (user) => {
    const client = connect(base, { auth: { token: user.token }, transports: ['websocket'], reconnection: false, timeout: 2000 });
    clients.push(client);
    await new Promise((resolve, reject) => { client.once('connect', resolve); client.once('connect_error', reject); });
    return client;
  };
  const [sa, sb, sc] = await Promise.all([a, b, c].map(socket));
  const ack = (client, event, data) => client.timeout(2000).emitWithAck(event, data);
  assert.equal((await ack(sa, 'chat:join', { matchId: match.id })).success, true);
  assert.equal((await ack(sc, 'chat:join', { matchId: match.id })).code, 403);

  const input = { matchId: match.id, content: 'Hi from a test account', clientMessageId: randomUUID() };
  const gotEvent = new Promise((resolve) => sb.once('chat:receive_message', resolve));
  const sent = await ack(sa, 'chat:send_message', input);
  assert.equal(sent.success, true);
  assert.equal((await gotEvent).id, sent.data.id);
  const repeated = await ack(sa, 'chat:send_message', input);
  assert.equal(repeated.data.id, sent.data.id);
  assert.equal((await request('GET', msgPath, a)).body.data.length, 1);
  const delivered = await ack(sb, 'chat:received', { matchId: match.id, messageId: sent.data.id });
  assert.equal(delivered.success, true);
  assert.ok((await request('GET', msgPath, a)).body.data[0].deliveredAt);

  const invitePath = '/' + match.id + '/invite';
  const invite = (await request('POST', invitePath, a, { place: 'Cafe', date: '2030-08-31', time: '17:30' })).body.data;
  assert.equal(invite.recipientId, b.id);
  assert.equal((await request('PATCH', invitePath + '/' + invite.id, a, { status: 'ACCEPTED' })).status, 403);
  assert.equal((await request('PATCH', invitePath + '/' + invite.id, c, { status: 'ACCEPTED' })).status, 403);
  const answers = await Promise.all(['ACCEPTED', 'DECLINED'].map((status) =>
    request('PATCH', invitePath + '/' + invite.id, b, { status })));
  assert.deepEqual(answers.map((res) => res.status).sort(), [200, 409]);
  assert.ok(['ACCEPTED', 'DECLINED'].includes((await request('GET', msgPath, a)).body.meetups[0].status));

  const blockedPath = '/blocked-users/' + b.id;
  assert.equal((await request('PUT', blockedPath, a)).status, 200);
  assert.equal((await request('GET', '/blocked-users', a)).body.data[0].id, b.id);
  assert.equal((await request('GET', msgPath, b)).status, 403);
  assert.equal((await ack(sb, 'chat:send_message', { ...input, clientMessageId: randomUUID() })).code, 403);
  assert.equal(db.canStartConversation(b.id, a.id), false);
  assert.equal((await request('DELETE', blockedPath, a)).status, 200);
  assert.equal(db.canStartConversation(b.id, a.id), true);
  assert.equal((await request('GET', msgPath, b)).status, 403);
});
