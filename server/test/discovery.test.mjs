import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';
import { getAge } from '../dist/services/eligibility.js';
import { distanceKm, freshCoordinates, parseCoordinates } from '../dist/services/geo.js';

const directory = await mkdtemp(join(tmpdir(), 'vibematch-discovery-'));
process.env.VIBEMATCH_DB_PATH = join(directory, 'test.sqlite');
process.env.SUPABASE_URL = process.env.SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_ANON_KEY = '';
const { db } = await import('../dist/db/store.js');
const { sqlite } = await import('../dist/db/sqlite.js');
assert.equal(sqlite.prepare('PRAGMA database_list').get().file, process.env.VIBEMATCH_DB_PATH, 'test must never use the default database');
const { generateToken } = await import('../dist/middleware/auth.js');
const { default: profile } = await import('../dist/routes/profile.routes.js');
const { default: users } = await import('../dist/routes/users.routes.js');
const { default: talkNow } = await import('../dist/routes/talkNow.routes.js');

const app = express();
app.use(express.json());
app.use('/profile', profile);
app.use('/users', users);
app.use('/talk-now', talkNow);
const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
after(async () => {
  await new Promise(resolve => server.close(resolve));
  sqlite.close();
  await rm(directory, { recursive: true, force: true });
});
const base = 'http://127.0.0.1:' + server.address().port;

async function user(id) {
  const now = new Date().toISOString();
  await db.createUser({ id, name: id, dateOfBirth: '1999-01-01', passwordHash: 'test-only', gender: 'Man',
    photos: ['https://example.test/a.png','https://example.test/b.png'], interests: ['Gaming', 'Movies', 'Music'], intents: ['Friendship'],
    isVerified: false, accountStatus: 'active', createdAt: now, updatedAt: now });
  sqlite.prepare('UPDATE users SET onboarding_finished_at = ? WHERE id = ?').run(now, id);
  return generateToken(id);
}
async function api(token, path, body, method = body ? 'PUT' : 'GET') {
  const res = await fetch(base + path, {
    method, headers: { Authorization: 'Bearer '+token, 'Content-Type': 'application/json' },
    ...(body && { body: JSON.stringify(body) }),
  });
  return { status: res.status, ...(await res.json()) };
}

const patna = { latitude: 25.5941, longitude: 85.1376 };
const nearby = { latitude: 25.602, longitude: 85.149 };
const delhi = { latitude: 28.6139, longitude: 77.209 };

test('calendar age and Haversine validation', () => {
  const now = new Date('2026-12-15T09:00:00Z');
  assert.equal(getAge('2008-12-15', now), 18);
  assert.equal(getAge('2008-12-16', now), 17);
  assert.equal(getAge('2008-02-31', now), null);
  assert.equal(getAge('2026-12-16', now), null);
  assert.deepEqual(parseCoordinates(0, 0), { latitude: 0, longitude: 0 });
  assert.equal(parseCoordinates(91, 0), null);
  assert.equal(freshCoordinates({ ...patna, updatedAt: '2026-01-01T00:00:00Z' }, now.getTime()), null);
  assert(distanceKm(patna, delhi) > 800);
  assert(distanceKm(patna, nearby) < 5);
});

test('authenticated nearby list and Talk Now use saved location, age, radius and visibility', async () => {
  const a = await user('Patna A'), b = await user('Patna B'), c = await user('Delhi C');
  assert.equal((await api(a, '/profile', { dateOfBirth: '2008-12-32' })).status, 400);
  assert.equal((await api(a, '/profile', { dateOfBirth: new Date().toISOString().slice(0, 10) })).status, 403);
  assert.equal((await api(a, '/profile/location', { locationName:'test', latitude:91, longitude:0 })).status, 400);
  assert.equal((await api(a, '/users/discovery')).locationRequired, true);
  for (const [token, coords, locationName] of [[a, patna, 'Patna'], [b, nearby, 'Patna'], [c, delhi, 'Delhi']]) {
    assert.equal((await api(token, '/profile/location', { ...coords, locationName, source: 'gps' })).status, 200);
  }
  let feed = (await api(a, '/users/discovery')).data;
  assert.deepEqual(feed.map(x => x.name), ['Patna B']);
  assert.equal(feed[0].latitude, undefined);
  assert.equal(feed[0].longitude, undefined);
  assert.equal(feed[0].distance, 'Within 5 km');

  assert.equal((await api(b, '/profile/preferences', { profileVisible:false, discoveryRadiusKm:10 })).status, 200);
  assert.deepEqual((await api(generateToken('Patna B'), '/profile/preferences')).data,
    { profileVisible: false, discoveryRadiusKm: 10 });
  assert.deepEqual((await api(a, '/users/discovery')).data, []);
  assert.equal((await api(b, '/talk-now/join', { topic:'Gaming' }, 'POST')).status, 403);
  await api(b, '/profile/preferences', { profileVisible: true });
  assert.equal((await api(b, '/profile/intent', { intents: ['not-supported'] })).status, 400);
  assert.deepEqual((await api(b, '/profile/intent', { intents: ['friendship', 'Just Talking', 'just_talking'] })).data,
    ['Friendship', 'Someone to Talk To']);
  await api(b, '/talk-now/join', { topic:'Gaming' }, 'POST');
  const filtered = await api(a, '/users/discovery?intent=friendship&mood=gaming');
  assert.deepEqual(filtered.availableMoods, ['Gaming']);
  assert.deepEqual(filtered.data.map(u => [u.name, u.mood, u.connectionIntents]), [
    ['Patna B', 'Gaming', ['Friendship', 'Someone to Talk To']],
  ]);
  assert.deepEqual((await api(a, '/users/discovery?intent=dating&mood=gaming')).data, []);
  await api(b, '/talk-now/leave', undefined, 'DELETE');
  assert.equal((await api(c, '/talk-now/join', { topic:'Gaming' }, 'POST')).matched, false);
  assert.equal((await api(a, '/talk-now/join', { topic:'Gaming' }, 'POST')).matched, false);
  assert.equal((await api(b, '/talk-now/join', { topic:'Gaming' }, 'POST')).match.name, 'Patna A');
  await api(a, '/profile/location', undefined, 'DELETE');
  feed = await api(a, '/users/discovery');
  assert.equal(feed.locationRequired, true);
  assert.deepEqual(feed.data, []);
});
