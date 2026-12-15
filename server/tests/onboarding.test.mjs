import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, realpathSync, symlinkSync } from 'node:fs';
import net from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function getTestPort() {
  const socket = net.createServer();
  await new Promise((resolve, reject) => socket.once('error', reject).listen(0, '127.0.0.1', resolve));
  const { port } = socket.address();
  await new Promise(resolve => socket.close(resolve));
  return port;
}

test('email re-login resumes the next persisted step and core features stay gated until completion', async () => {
  const fixture = mkdtempSync(path.join(tmpdir(), 'vibematch-onboarding-test-'));
  const port = await getTestPort();
  const sessionSecret = 'onboarding-ci-placeholder-never-used-outside-isolated-tests';
  cpSync(path.join(root, 'dist'), path.join(fixture, 'dist'), { recursive: true });
  cpSync(path.join(root, 'package.json'), path.join(fixture, 'package.json'));
  symlinkSync(realpathSync(path.join(root, 'node_modules')), path.join(fixture, 'node_modules'), 'dir');
  const start = () => spawn(process.execPath, ['dist/index.js'], {
    cwd: fixture,
    env: {
      PATH: process.env.PATH, NODE_ENV: 'test',
      PORT: String(port), JWT_SECRET: sessionSecret,
      CLIENT_ORIGIN: 'http://127.0.0.1:8081',
    },
    stdio: 'ignore',
  });
  let server = start();
  const stop = async () => {
    if (server.exitCode !== null) return;
    await new Promise(resolve => {
      server.once('exit', resolve);
      server.kill();
    });
  };
  const origin = `http://127.0.0.1:${port}/api`;
  async function ready() {
    for (let i = 0; i < 50; i++) {
      try {
        const response = await fetch(origin + '/health');
        if (response.ok) return;
      } catch {}
      await delay(100);
    }
    throw new Error('VibeMatch did not start');
  }
  const request = async (method, route, { token, body } = {}) => {
    const response = await fetch(origin + route, {
      method,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { http: response.status, ...(await response.json()) };
  };
  try {
    await ready();
    const { db } = await import(pathToFileURL(path.join(fixture, 'dist/db/store.js')).href);
    const email = 'workflow-test@example.test';
    const signIn = async (otp) => {
      db.createOtp(email, otp, 5);
      const session = await request('POST', '/auth/email/verify', { body: { email, otp } });
      assert.equal(session.http, 200);
      assert.equal(typeof session.token, 'string');
      return session;
    };

    const first = await signIn('836287');
    const { token } = first;
    assert.equal(first.onboarding.nextStep, 'profile');
    assert.equal((await request('GET', '/users/discovery', { token })).http, 403);
    assert.equal((await request('POST', '/profile/onboarding/complete', { token })).http, 409);
    assert.equal((await request('PUT', '/profile', { token, body: { name: 'QA Person', dateOfBirth: '1998-03-14', gender: 'Woman' } })).http, 200);
    const again = await signIn('271348');
    assert.equal(again.profileComplete, false);
    assert.equal(again.onboarding.nextStep, 'photos');
    assert.equal((await request('GET', '/profile/completion', { token })).nextStep, 'photos');
    // Fixture images are seeded, so this test exercises onboarding progress independently from the upload transport.
    db.setUserPhotos(first.user.id, ['https://example.test/a.png', 'https://example.test/b.png']);
    assert.equal((await request('GET', '/profile/completion', { token })).nextStep, 'interests');
    assert.equal((await request('PUT', '/profile/interests', { token, body: { interests: ['Music', 'music', 'Music'] } })).http, 400);
    assert.equal((await request('PUT', '/profile/interests', { token, body: { interests: ['Music', 'Gaming', 'Books'] } })).http, 200);
    assert.equal((await request('GET', '/profile/completion', { token })).nextStep, 'intent');
    assert.equal((await request('PUT', '/profile/intent', { token, body: { intents: ['Friendship'] } })).http, 200);
    assert.equal((await request('GET', '/profile/completion', { token })).nextStep, 'location');
    assert.equal((await request('POST', '/profile/onboarding/complete', { token })).completed, true);
    assert.equal((await request('GET', '/profile/completion', { token })).completed, true);
    assert.equal((await request('GET', '/social/feed', { token })).http, 200);

    await stop();
    server = start();
    await ready();
    const resumed = await signIn('361928');
    assert.equal(resumed.onboarding.nextStep, null);
    assert.equal(resumed.profileComplete, true);
    assert.equal((await request('GET', '/auth/me', { token: resumed.token })).onboarding.completed, true);
  } finally {
    await stop();
    rmSync(fixture, { recursive: true, force: true });
  }
});
