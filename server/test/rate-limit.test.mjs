import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WindowCounter } from '../dist/lib/rateLimit.js';

test('window counter expires hits inside its window', () => {
  const counter = new WindowCounter(1_000, 10);
  assert.equal(counter.add('user@example.test', 0).length, 1);
  assert.equal(counter.add('user@example.test', 10).length, 2);
  assert.equal(counter.hits('user@example.test', 500).length, 2);
  assert.equal(counter.hits('user@example.test', 1_200).length, 0);
  assert.equal(counter.size, 0, 'expired keys are dropped');
});

test('window counter caps how many keys it keeps', () => {
  const counter = new WindowCounter(60_000, 3);
  for (let index = 0; index < 50; index += 1) counter.add(`key-${index}`, 1_000);
  assert.ok(counter.size <= 3, `kept ${counter.size} keys`);
});

test('window counter clear forgets one key only', () => {
  const counter = new WindowCounter(60_000, 10);
  counter.add('a', 1_000);
  counter.add('b', 1_000);
  counter.clear('a');
  assert.equal(counter.hits('a', 1_000).length, 0);
  assert.equal(counter.hits('b', 1_000).length, 1);
});
