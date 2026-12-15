import type { DatabaseSync } from 'node:sqlite';

export function migrateVerificationStatus(db: DatabaseSync): void {
  // A transaction ensures the old untrusted values are cleared exactly once.
  db.exec('BEGIN IMMEDIATE');
  try {
    const columns = db.prepare('PRAGMA table_info(users)').all();
    if (!columns.some(column => column.name === 'verification_status')) {
      db.exec(`
        ALTER TABLE users ADD COLUMN verification_status TEXT NOT NULL DEFAULT 'unverified'
          CHECK (verification_status IN ('unverified', 'pending', 'verified', 'failed'));
        UPDATE users SET is_verified = 0 WHERE is_verified <> 0;
      `);
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
