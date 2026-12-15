import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { migrateVerificationStatus } from '../dist/db/verificationMigration.js';

test('legacy badges are invalidated without deleting existing accounts', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec("CREATE TABLE users (name TEXT NOT NULL, is_verified INTEGER DEFAULT 0); INSERT INTO users VALUES ('Returning user', 1);");
    migrateVerificationStatus(db);
    const first = db.prepare('SELECT * FROM users').get();
    assert.equal(first.name, 'Returning user');
    assert.equal(first.is_verified, 0);
    assert.equal(first.verification_status, 'unverified');
    assert.throws(() => db.exec("UPDATE users SET verification_status = 'unknown'"), /CHECK/);
    db.exec("INSERT INTO users (name) VALUES ('New user')");
    assert.equal(db.prepare("SELECT verification_status FROM users WHERE name = 'New user'").get().verification_status, 'unverified');
    migrateVerificationStatus(db);
    assert.equal(db.prepare('SELECT count(*) AS count FROM users').get().count, 2);
  } finally {
    db.close();
  }
});
