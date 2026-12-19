import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';

const directory = await mkdtemp(join(tmpdir(), 'vibematch-stories-'));
process.env.VIBEMATCH_DB_PATH = join(directory, 'test.sqlite');
process.env.SUPABASE_URL = process.env.SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_ANON_KEY = '';
const { db } = await import('../dist/db/store.js');
const { sqlite } = await import('../dist/db/sqlite.js');
assert.equal(sqlite.prepare('PRAGMA database_list').get().file, process.env.VIBEMATCH_DB_PATH, 'test must never use the default database');
const { generateToken } = await import('../dist/middleware/auth.js');
const { default: social } = await import('../dist/routes/social.routes.js');

const app = express();
app.use(express.json());
app.use('/social', social);
const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
after(async () => {
  await new Promise(resolve => server.close(resolve));
  sqlite.close();
  await rm(directory, { recursive: true, force: true });
});
const base = 'http://127.0.0.1:' + server.address().port;

async function user(id) {
  const now = new Date().toISOString();
  await db.createUser({ id, name: id, dateOfBirth: '1999-01-01', passwordHash: 'test-only',
    photos: ['https://example.test/a.png'], interests: ['Music'], intents: ['Friendship'],
    isVerified: false, accountStatus: 'active', createdAt: now, updatedAt: now });
  return generateToken(id);
}

async function getStories(token) {
  const res = await fetch(base + '/social/stories', { headers: { authorization: 'Bearer ' + token } });
  return { status: res.status, body: await res.json() };
}

test('stories that have not expired are returned', async () => {
  const token = await user('story-author');
  db.createStory('story-author', 'https://example.test/story.png');

  const { status, body } = await getStories(token);
  assert.equal(status, 200);
  assert.equal(body.success, true);
  assert.equal(body.data.length, 1, 'an unexpired story must appear in the feed');
  assert.equal(body.data[0].user.id, 'story-author');
  assert.equal(body.data[0].stories.length, 1);
  assert.equal(body.data[0].stories[0].mediaUrl, 'https://example.test/story.png');
});

test('stories past their expiry are left out', async () => {
  const token = await user('story-viewer');
  const now = Date.now();
  sqlite.prepare('INSERT INTO stories (id, user_id, media_url, expires_at, created_at) VALUES (?, ?, ?, ?, ?)').run(
    'expired-story',
    'story-viewer',
    'https://example.test/old.png',
    new Date(now - 60_000).toISOString(),
    new Date(now - 25 * 60 * 60_000).toISOString(),
  );

  const { status, body } = await getStories(token);
  assert.equal(status, 200);
  assert.equal(
    body.data.some((group) => group.user.id === 'story-viewer'),
    false,
    'an expired story must not appear in the feed',
  );
});
