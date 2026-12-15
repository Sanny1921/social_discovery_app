const assert = require('node:assert/strict');
const test = require('node:test');
const { getConfiguredEndpoints, validateReleaseEnvironment } = require('../src/config/endpoint');

test('web, Android and iOS share configured HTTPS API and Socket.IO origins', () => {
  assert.deepEqual(getConfiguredEndpoints('https://API.example.com:443/api/', true), {
    apiBaseUrl: 'https://api.example.com/api',
    socketBaseUrl: 'https://api.example.com',
  });
  assert.equal(getConfiguredEndpoints('https://app.example.com', true).apiBaseUrl, 'https://app.example.com/api');
});

test('release requires an external HTTPS origin, not an implicit origin or localhost', () => {
  for (const invalid of [
    undefined, '', '/api', 'http://api.example.com', 'https://localhost', 'https://127.0.0.1',
    'https://[::1]', 'https://test.local', 'https://api.internal', 'https://foo', 'https://api.123',
    'https://api.example.com:65536', 'https://api.example.com/path',
    'https://user:password@api.example.com', 'https://api.example.com?token=test',
  ]) assert.throws(() => getConfiguredEndpoints(invalid, true), /public HTTPS/);
});

test('dev supports local emulator and LAN; preview and production refuse demo', () => {
  assert.equal(getConfiguredEndpoints('http://10.0.2.2:5000/api', false).socketBaseUrl, 'http://10.0.2.2:5000');
  assert.equal(getConfiguredEndpoints('http://localhost:5000', false).apiBaseUrl, 'http://localhost:5000/api');
  assert.throws(() => validateReleaseEnvironment({
    EXPO_PUBLIC_API_URL: 'https://api.example.com', EXPO_PUBLIC_DEMO_MODE: 'true',
  }), /Demo mode/);
});
