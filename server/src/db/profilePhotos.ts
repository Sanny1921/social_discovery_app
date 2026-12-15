import { randomUUID } from 'node:crypto';
import type { User } from './store.js';
import { db } from './store.js';
import { sqlite } from './sqlite.js';
import { managedPhotoId } from './profilePhotoRefs.js';

// Additive migration. Binaries share the primary DB's backup and restore boundary.
// Legacy profile rows are not overwritten or deleted by startup.
sqlite.exec(`
  CREATE TABLE IF NOT EXISTS profile_photo_assets (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    content BLOB NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS profile_photo_assets_owner_idx ON profile_photo_assets(user_id);
`);

type Entry = { retain: string } | { jpeg: Buffer };
type Asset = { user_id: string; content: Uint8Array };
type VisibleUser = User & { profileVisible?: boolean };

export function replaceProfilePhotos(userId: string, entries: Entry[]): string[] {
  sqlite.exec('BEGIN IMMEDIATE');
  try {
    const current = db.findUserById(userId);
    if (!current) throw new Error('Profile not found');
    const existing = new Set(current.photos);
    const kept = new Set<string>();
    const insert = sqlite.prepare('INSERT INTO profile_photo_assets (id, user_id, content, created_at) VALUES (?, ?, ?, ?)');
    const now = new Date().toISOString();
    const photos = entries.map((input) => {
      if ('retain' in input) {
        if (!existing.has(input.retain) || kept.has(input.retain)) {
          throw Object.assign(new Error('A saved photo is no longer on your profile. Reload and try again.'), { status: 409 });
        }
        kept.add(input.retain);
        return input.retain;
      }
      const id = randomUUID();
      insert.run(id, userId, input.jpeg, now);
      return `/api/profile/photos/${id}/content`;
    });

    db.setUserPhotos(userId, photos);
    if (photos.length === 0) sqlite.prepare("UPDATE users SET avatar = '' WHERE id = ?").run(userId);
    const activeIds = new Set(photos.map(managedPhotoId));
    const stale = sqlite.prepare('SELECT id FROM profile_photo_assets WHERE user_id = ?').all(userId);
    const remove = sqlite.prepare('DELETE FROM profile_photo_assets WHERE user_id = ? AND id = ?');
    for (const { id } of stale) if (!activeIds.has(String(id))) remove.run(userId, id);
    sqlite.exec('COMMIT');
    return photos;
  } catch (error) {
    sqlite.exec('ROLLBACK');
    throw error;
  }
}

export function readProfilePhoto(viewerId: string, assetId: string): Uint8Array | null {
  // Don't load the image BLOB until after the visibility/relationship decision.
  const row = sqlite.prepare('SELECT user_id FROM profile_photo_assets WHERE id = ?').get(assetId) as Pick<Asset, 'user_id'> | undefined;
  if (!row) return null;
  const owner = db.findUserById(row.user_id) as VisibleUser | undefined;
  const ref = `/api/profile/photos/${assetId}/content`;
  if (!owner || owner.accountStatus !== 'active' || !owner.photos.includes(ref)) return null;
  if (owner.id !== viewerId) {
    const blocked = sqlite.prepare(`
      SELECT 1 FROM blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)
    `).get(viewerId, owner.id, owner.id, viewerId);
    if (blocked) return null;

    const existingMatch = sqlite.prepare(`
      SELECT 1 FROM matches WHERE status = 'active' AND
        ((user_a_id = ? AND user_b_id = ?) OR (user_a_id = ? AND user_b_id = ?))
    `).get(viewerId, owner.id, owner.id, viewerId);
    if (!existingMatch) {
      // Apply the same eligibility and visibility gate as discovery (without
      // guessing distances here or revoking avatars in existing chats).
      if (owner.profileVisible === false) return null;
      const dob = owner.dateOfBirth;
      const cutoff = new Date();
      cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 18);
      if (!dob || !/^\d{4}-\d{2}-\d{2}$/.test(dob) || dob > cutoff.toISOString().slice(0, 10)) return null;
    }
  }
  return (sqlite.prepare('SELECT content FROM profile_photo_assets WHERE id = ?').get(assetId) as Pick<Asset, 'content'> | undefined)?.content ?? null;
}
