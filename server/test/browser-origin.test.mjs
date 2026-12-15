import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allowsBrowserOrigin } from '../dist/config/browser-origin.js';

test('production accepts exact allowed HTTPS browser origins and native requests only', () => {
  const original = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = 'production';
    const allowed = 'https://app.example.com, https://preview.example.com';
    assert.equal(allowsBrowserOrigin('https://app.example.com', allowed), true);
    assert.equal(allowsBrowserOrigin('https://preview.example.com', allowed), true);
    assert.equal(allowsBrowserOrigin('https://app.example.com.evil.test', allowed), false);
    assert.equal(allowsBrowserOrigin('http://app.example.com', allowed), false);
    assert.equal(allowsBrowserOrigin('http://app.example.com', 'http://app.example.com'), false);
    assert.equal(allowsBrowserOrigin('https://app.example.com', '*'), false);
    assert.equal(allowsBrowserOrigin('null', allowed), false);
    assert.equal(allowsBrowserOrigin(undefined, allowed), true);
  } finally {
    if (original === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = original;
  }
});
