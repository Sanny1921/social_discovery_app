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

test('production web and native import the configured backend without deriving it from frontend host', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const vm = require('node:vm');
  const ts = require('typescript');
  const source = fs.readFileSync(path.resolve(__dirname, '../src/config/api.ts'), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  for (const platform of ['web', 'android', 'ios']) {
    const exported = {};
    vm.runInNewContext(outputText, {
      exports: exported,
      __DEV__: false,
      window: { location: { hostname: 'frontend.example.com' } },
      process: { env: { EXPO_PUBLIC_API_URL: 'https://backend.example.com/api' } },
      require: (name) => ({
        'expo-constants': { default: {} },
        'react-native': { Platform: { OS: platform } },
        './demo': { DEMO_MODE: false },
        './endpoint': require('../src/config/endpoint'),
      })[name],
    });
    assert.equal(exported.getApiBaseUrl(), 'https://backend.example.com/api');
    assert.equal(exported.getSocketBaseUrl(), 'https://backend.example.com');
  }
});

test('Metro transform caches are partitioned by the selected public API URL', () => {
  const { spawnSync } = require('node:child_process');
  const { resolve } = require('node:path');
  const root = resolve(__dirname, '..');
  function version(api) {
    const result = spawnSync(process.execPath, ['-p', 'require("./metro.config.js").cacheVersion'], {
      cwd: root, encoding: 'utf8', env: { ...process.env, EXPO_PUBLIC_API_URL: api },
    });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  }
  const apiA = 'https://preview.example.com/api';
  const apiB = 'https://production.example.com/api';
  const a = version(apiA);
  assert.ok(a);
  assert.equal(a, version(apiA));
  assert.notEqual(a, version(apiB));
  assert.ok(!a.includes(apiA));
});
