const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

const source = fs.readFileSync(path.resolve(__dirname, '../src/services/users.ts'), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function loadClient({ status, response, networkError, authenticated = true }) {
  const moduleOutput = { exports: {} };
  const cacheUpdates = [];
  const mocks = {
    '../config/api': { API_BASE_URL: 'https://api.example.test/api' },
    '../utils/storage': {
      getAccessToken: async () => authenticated ? 'test-session' : null,
      getUserCache: async () => ({}),
      saveUserCache: async (value) => cacheUpdates.push(value),
    },
    '../data/mockData': { updateActiveUser: () => {} },
  };
  vm.runInNewContext(compiled, {
    exports: moduleOutput.exports,
    module: moduleOutput,
    console,
    require: (key) => mocks[key] ?? {},
    fetch: async () => {
      if (networkError) throw new Error('offline');
      return { ok: status >= 200 && status < 300, status, json: async () => response };
    },
    AbortController, setTimeout, clearTimeout,
  });
  return { client: moduleOutput.exports, cacheUpdates };
}

test('failed onboarding writes do not pretend success or update the cache', async () => {
  const { client, cacheUpdates } = loadClient({ status: 503, response: { success: false } });
  await assert.rejects(client.updateBasicProfile({ name: 'Test Person' }), /try again/i);
  await assert.rejects(client.saveUserInterests(['Books', 'Gaming', 'Music']), /try again/i);
  await assert.rejects(client.saveUserIntents(['Friendship']), /try again/i);
  await assert.rejects(client.saveUserLocation('Test area', 25.6, 85.1, 'gps'), /try again/i);
  assert.equal(cacheUpdates.length, 0);
});

test('network loss and unavailable session preserve unsaved input for retry', async () => {
  const offline = loadClient({ networkError: true });
  await assert.rejects(offline.client.updateBasicProfile({ name: 'Test Person' }), /connection/i);
  const signedOut = loadClient({ authenticated: false });
  await assert.rejects(signedOut.client.updateBasicProfile({ name: 'Test Person' }), /sign in/i);
  assert.equal(offline.cacheUpdates.length + signedOut.cacheUpdates.length, 0);
});

test('the successful retry caches the server-confirmed profile', async () => {
  const { client, cacheUpdates } = loadClient({ status: 200, response: { success: true, data: { name: 'Test Person' } } });
  assert.equal(await client.updateBasicProfile({ name: 'Test Person' }), true);
  assert.equal(cacheUpdates.length, 1);
  assert.equal(cacheUpdates[0].name, 'Test Person');
});
