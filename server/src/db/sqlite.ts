import { DatabaseSync } from 'node:sqlite';
import '../config/env.js';
import path from 'path';
import fs from 'fs';
import { migrateVerificationStatus } from './verificationMigration.js';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const configuredDbFile = process.env.VIBEMATCH_DB_PATH?.trim();
if (configuredDbFile && !path.isAbsolute(configuredDbFile)) {
  throw new Error('VIBEMATCH_DB_PATH must be an absolute file path');
}
const DB_FILE = configuredDbFile || path.resolve(__dirname, '../../data/vibematch.db');
const DATA_DIR = path.dirname(DB_FILE);

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export const sqlite = new DatabaseSync(DB_FILE);

sqlite.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE,
    phone TEXT UNIQUE,
    password_hash TEXT NOT NULL,
    date_of_birth TEXT,
    gender TEXT DEFAULT '',
    bio TEXT DEFAULT '',
    occupation TEXT DEFAULT '',
    education TEXT DEFAULT '',
    relationship_goal TEXT DEFAULT '',
    avatar TEXT DEFAULT '',
    is_verified INTEGER DEFAULT 0,
    account_status TEXT DEFAULT 'active',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS otps (
    id TEXT PRIMARY KEY,
    phone TEXT NOT NULL,
    otp TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    verified INTEGER DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS profile_photos (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    url TEXT NOT NULL,
    display_order INTEGER DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS user_interests (
    user_id TEXT NOT NULL,
    interest TEXT NOT NULL,
    PRIMARY KEY (user_id, interest),
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS user_intents (
    user_id TEXT NOT NULL,
    intent TEXT NOT NULL,
    PRIMARY KEY (user_id, intent),
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS user_locations (
    user_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    latitude REAL,
    longitude REAL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS talk_now_sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    topic TEXT NOT NULL,
    status TEXT DEFAULT 'searching',
    latitude REAL,
    longitude REAL,
    started_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    matched_at TEXT,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS matches (
    id TEXT PRIMARY KEY,
    user_a_id TEXT NOT NULL,
    user_b_id TEXT NOT NULL,
    topic TEXT NOT NULL,
    status TEXT DEFAULT 'active',
    created_at TEXT NOT NULL,
    FOREIGN KEY(user_a_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(user_b_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    match_id TEXT NOT NULL,
    sender_id TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY(match_id) REFERENCES matches(id) ON DELETE CASCADE,
    FOREIGN KEY(sender_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS meet_proposals (
    id TEXT PRIMARY KEY,
    match_id TEXT NOT NULL,
    proposed_by TEXT NOT NULL,
    recipient_id TEXT NOT NULL,
    place TEXT NOT NULL,
    date TEXT NOT NULL,
    time TEXT NOT NULL,
    note TEXT DEFAULT '',
    status TEXT DEFAULT 'PENDING',
    created_at TEXT NOT NULL,
    FOREIGN KEY(match_id) REFERENCES matches(id) ON DELETE CASCADE,
    FOREIGN KEY(proposed_by) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(recipient_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS blocks (
    id TEXT PRIMARY KEY,
    blocker_id TEXT NOT NULL,
    blocked_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE(blocker_id, blocked_id),
    FOREIGN KEY(blocker_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(blocked_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS posts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    caption TEXT,
    media_url TEXT NOT NULL,
    likes_count INTEGER DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS post_likes (
    post_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    PRIMARY KEY(post_id, user_id),
    FOREIGN KEY(post_id) REFERENCES posts(id) ON DELETE CASCADE,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS stories (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    media_url TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

try {
  sqlite.exec('ALTER TABLE users ADD COLUMN two_factor_enabled INTEGER DEFAULT 0;');
} catch {}
try {
  sqlite.exec('ALTER TABLE users ADD COLUMN phone_verified INTEGER DEFAULT 0;');
} catch {}
try {
  sqlite.exec('ALTER TABLE otps ADD COLUMN attempts INTEGER DEFAULT 0;');
} catch {}



for (const statement of [
  'ALTER TABLE users ADD COLUMN profile_visible INTEGER NOT NULL DEFAULT 1',
  'ALTER TABLE users ADD COLUMN discovery_radius_km INTEGER NOT NULL DEFAULT 5',
  "ALTER TABLE user_locations ADD COLUMN source TEXT NOT NULL DEFAULT 'manual'",
]) {
  try { sqlite.exec(statement); }
  catch (error) { if (!(error instanceof Error) || !error.message.includes('duplicate column name')) throw error; }
}
migrateVerificationStatus(sqlite);
// Install once and grandfather only existing accounts whose required profile
// steps were already persisted. Older device-local gallery paths are retained
// for data preservation but do not qualify as persisted photos.
if (!(sqlite.prepare('PRAGMA table_info(users)').all() as { name: string }[])
  .some(column => column.name === 'onboarding_finished_at')) {
  sqlite.exec('BEGIN IMMEDIATE');
  try {
    sqlite.exec(`
      ALTER TABLE users ADD COLUMN onboarding_finished_at TEXT;
      UPDATE users SET onboarding_finished_at = CURRENT_TIMESTAMP
        WHERE length(trim(name)) >= 2 AND trim(gender) <> ''
          AND date_of_birth IS NOT NULL
          AND (SELECT COUNT(DISTINCT url) FROM profile_photos p
            WHERE p.user_id = users.id AND (p.url LIKE 'https://%' OR p.url LIKE 'http://%' OR p.url LIKE '/api/profile/photos/%/content')) >= 2
          AND (SELECT COUNT(DISTINCT lower(trim(interest))) FROM user_interests i
            WHERE i.user_id = users.id AND trim(interest) <> '') >= 3
          AND EXISTS (SELECT 1 FROM user_intents i WHERE i.user_id = users.id AND trim(intent) <> '');
      COMMIT;
    `);
  } catch (error) {
    sqlite.exec('ROLLBACK');
    throw error;
  }
}

// Optional fields keep existing chats readable when the database is upgraded.
const messageColumns = new Set(sqlite.prepare('PRAGMA table_info(messages)').all().map((row) => row.name));
if (!messageColumns.has('client_message_id')) sqlite.exec('ALTER TABLE messages ADD COLUMN client_message_id TEXT');
if (!messageColumns.has('delivered_at')) sqlite.exec('ALTER TABLE messages ADD COLUMN delivered_at TEXT');
sqlite.exec(`CREATE UNIQUE INDEX IF NOT EXISTS messages_client_key
  ON messages(match_id, sender_id, client_message_id) WHERE client_message_id IS NOT NULL`);

// --- Play Store readiness additions: reports, push tokens, notification
// preferences, public account-deletion requests, terms acceptance. ---
for (const statement of [
  'ALTER TABLE users ADD COLUMN terms_version TEXT',
  'ALTER TABLE users ADD COLUMN terms_accepted_at TEXT',
]) {
  try { sqlite.exec(statement); }
  catch (error) { if (!(error instanceof Error) || !error.message.includes('duplicate column name')) throw error; }
}

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS reports (
    id TEXT PRIMARY KEY,
    reporter_id TEXT NOT NULL,
    reported_user_id TEXT NOT NULL,
    match_id TEXT,
    message_id TEXT,
    reason TEXT NOT NULL,
    details TEXT DEFAULT '',
    status TEXT DEFAULT 'open',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS push_tokens (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token TEXT NOT NULL,
    platform TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(user_id, token),
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS notification_prefs (
    user_id TEXT PRIMARY KEY,
    new_matches INTEGER NOT NULL DEFAULT 1,
    new_messages INTEGER NOT NULL DEFAULT 1,
    talk_now INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS deletion_requests (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    token_hash TEXT NOT NULL,
    reason TEXT DEFAULT '',
    status TEXT DEFAULT 'pending',
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    confirmed_at TEXT
  );

  CREATE INDEX IF NOT EXISTS reports_created_idx ON reports(created_at DESC);
  CREATE INDEX IF NOT EXISTS push_tokens_user_idx ON push_tokens(user_id);
  CREATE INDEX IF NOT EXISTS deletion_requests_email_idx ON deletion_requests(email);
`);
