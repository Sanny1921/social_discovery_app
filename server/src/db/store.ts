import { isProfilePhotoRef } from './profilePhotoRefs.js';
import { v4 as uuidv4 } from 'uuid';
import crypto from 'crypto';
import { ENV } from '../config/env.js';
import { sqlite } from './sqlite.js';
import { getAge, isAdult } from '../services/eligibility.js';
import { getOnboardingProgress } from '../services/onboarding-progress.js';
import { DISCOVERY_INTENTS, normalizeIntent } from '../services/intents.js';
import { DEFAULT_RADIUS, distanceKm, freshCoordinates, type LocationSource } from '../services/geo.js';
import { supabase, isSupabaseConfigured } from './supabase.js';

function hashOtpCode(target: string, otp: string): string {
  return crypto.createHash('sha256').update(`${target.trim().toLowerCase()}:${otp.trim()}`).digest('hex');
}

export type VerificationStatus = 'unverified' | 'pending' | 'verified' | 'failed';

export interface User {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  passwordHash: string;
  dateOfBirth?: string | null;
  gender?: string;
  bio?: string;
  occupation?: string;
  education?: string;
  relationshipGoal?: string;
  avatar?: string;
  photos: string[];
  interests: string[];
  intents: string[];
  isVerified: boolean;
  verificationStatus?: VerificationStatus;
  onboardingFinishedAt?: string | null;
  termsVersion?: string | null;
  termsAcceptedAt?: string | null;
  phoneVerified?: boolean;
  twoFactorEnabled?: boolean;
  accountStatus: 'active' | 'suspended' | 'deleted';
  profileVisible?: boolean;
  discoveryRadiusKm?: number;
  location?: {
    name: string;
    latitude?: number;
    longitude?: number;
    source?: LocationSource;
    updatedAt: string;
  } | null;
  createdAt: string;
  updatedAt: string;
}

export interface TalkNowSession {
  id: string;
  userId: string;
  topic: string;
  status: 'searching' | 'matched' | 'cancelled' | 'expired';
  latitude?: number;
  longitude?: number;
  startedAt: string;
  expiresAt: string;
  matchedAt?: string;
}

export interface Match {
  id: string;
  userAId: string;
  userBId: string;
  topic: string;
  status: 'active' | 'ended';
  createdAt: string;
}

export interface Message {
  id: string;
  matchId: string;
  senderId: string;
  content: string;
  createdAt: string;
  clientMessageId?: string;
  deliveredAt?: string;
}

export interface MeetProposal {
  id: string;
  matchId: string;
  proposedBy: string;
  recipientId: string;
  place: string;
  date: string;
  time: string;
  note?: string;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'CANCELLED';
  createdAt: string;
}

export interface FeedPost {
  id: string;
  userId: string;
  caption?: string;
  visibility: string;
  createdAt: string;
  media: { id: string; url: string; position: number }[];
  user: {
    id: string;
    name: string;
    age: number;
    avatar: string;
    bio?: string;
    verificationStatus?: string;
    isVerified?: boolean;
  };
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
}

// Upper bound on profiles hydrated for one discovery request.
const DISCOVERY_CANDIDATE_LIMIT = 500;

const DEFAULT_INTERESTS = [
  { id: 'gaming', name: 'Gaming' },
  { id: 'dancing', name: 'Dancing' },
  { id: 'music', name: 'Music' },
  { id: 'movies', name: 'Movies' },
  { id: 'photography', name: 'Photography' },
  { id: 'books', name: 'Books' },
  { id: 'traveling', name: 'Traveling' },
  { id: 'gym_fitness', name: 'Gym & Fitness' },
];

class DatabaseStore {
  public getInterests() {
    return DEFAULT_INTERESTS;
  }

  public getIntents() {
    return DISCOVERY_INTENTS;
  }

  public createOtp(target: string, otp: string, expiryMinutes = ENV.OTP_EXPIRY_MINUTES): { id: string; expiresAt: string } {
    const cleanTarget = target.trim().toLowerCase();
    const id = uuidv4();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + expiryMinutes * 60 * 1000).toISOString();
    const otpHash = hashOtpCode(cleanTarget, otp);

    sqlite.prepare('DELETE FROM otps WHERE phone = ?').run(cleanTarget);
    sqlite
      .prepare('INSERT INTO otps (id, phone, otp, expires_at, verified, attempts, created_at) VALUES (?, ?, ?, ?, 0, 0, ?)')
      .run(id, cleanTarget, otpHash, expiresAt, now.toISOString());

    return { id, expiresAt };
  }

  public deleteOtp(target: string): void {
    const cleanTarget = target.trim().toLowerCase();
    sqlite.prepare('DELETE FROM otps WHERE phone = ?').run(cleanTarget);
  }

  public verifyOtpDetailed(
    target: string,
    inputOtp: string,
    maxAttempts = 5
  ): { valid: boolean; reason?: 'not_found' | 'expired' | 'max_attempts' | 'invalid' } {
    const cleanTarget = target.trim().toLowerCase();
    const row = sqlite
      .prepare('SELECT * FROM otps WHERE phone = ? AND verified = 0 ORDER BY created_at DESC LIMIT 1')
      .get(cleanTarget) as any;

    if (!row) return { valid: false, reason: 'not_found' };

    if (new Date(row.expires_at).getTime() < Date.now()) {
      sqlite.prepare('DELETE FROM otps WHERE id = ?').run(row.id);
      return { valid: false, reason: 'expired' };
    }

    const attempts = Number(row.attempts || 0);
    if (attempts >= maxAttempts) {
      return { valid: false, reason: 'max_attempts' };
    }

    const expectedHash = hashOtpCode(cleanTarget, inputOtp);
    const matches =
      row.otp.length === expectedHash.length &&
      crypto.timingSafeEqual(Buffer.from(row.otp, 'utf8'), Buffer.from(expectedHash, 'utf8'));

    if (!matches) {
      sqlite.prepare('UPDATE otps SET attempts = COALESCE(attempts, 0) + 1 WHERE id = ?').run(row.id);
      if (attempts + 1 >= maxAttempts) {
        return { valid: false, reason: 'max_attempts' };
      }
      return { valid: false, reason: 'invalid' };
    }

    sqlite.prepare('UPDATE otps SET verified = 1 WHERE id = ?').run(row.id);
    return { valid: true };
  }

  public async createUser(user: User): Promise<User> {
    const stmt = sqlite.prepare(`
      INSERT INTO users (
        id, name, email, phone, password_hash, date_of_birth, gender, bio,
        occupation, education, relationship_goal, avatar, is_verified, account_status,
        two_factor_enabled, phone_verified, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      user.id,
      user.name,
      user.email || null,
      user.phone || null,
      user.passwordHash,
      user.dateOfBirth || null,
      user.gender || '',
      user.bio || '',
      user.occupation || '',
      user.education || '',
      user.relationshipGoal || '',
      user.avatar || '',
      0,
      user.accountStatus || 'active',
      user.twoFactorEnabled ? 1 : 0,
      user.phoneVerified ? 1 : 0,
      user.createdAt,
      user.updatedAt
    );

    if (user.photos && user.photos.length > 0) {
      this.setUserPhotos(user.id, user.photos);
    }
    if (user.interests && user.interests.length > 0) {
      this.setUserInterests(user.id, user.interests);
    }
    if (user.intents && user.intents.length > 0) {
      this.setUserIntents(user.id, user.intents);
    }
    if (user.location) {
      this.setUserLocation(user.id, user.location.name, user.location.latitude, user.location.longitude);
    }

    if (isSupabaseConfigured() && supabase) {
      try {
        await supabase.from('profiles').upsert({
          id: user.id,
          display_name: user.name,
          phone: user.phone || null,
          email: user.email || null,
          date_of_birth: user.dateOfBirth || null,
          gender: user.gender || '',
          bio: user.bio || '',
          occupation: user.occupation || '',
          education: user.education || '',
          relationship_goal: user.relationshipGoal || '',
          avatar_path: user.avatar || '',
          account_status: user.accountStatus || 'active',
          two_factor_enabled: Boolean(user.twoFactorEnabled),
          phone_verified: Boolean(user.phoneVerified),
        });
      } catch (e) {
        console.warn('[Supabase Sync Warning]', e);
      }
    }

    return user;
  }

  public findUserById(id: string): User | undefined {
    const row = sqlite.prepare('SELECT * FROM users WHERE id = ?').get(id) as any;
    if (!row) return undefined;
    return this.hydrateUser(row);
  }

  public findUserByEmail(email: string): User | undefined {
    const row = sqlite.prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)').get(email) as any;
    if (!row) return undefined;
    return this.hydrateUser(row);
  }

  private hydrateUser(row: any): User {
    const photos = (
      sqlite
        .prepare('SELECT url FROM profile_photos WHERE user_id = ? ORDER BY display_order ASC')
        .all(row.id) as any[]
    ).map((p) => p.url).filter(isProfilePhotoRef);

    const interests = (
      sqlite.prepare('SELECT interest FROM user_interests WHERE user_id = ?').all(row.id) as any[]
    ).map((i) => i.interest);

    const intents = (
      sqlite.prepare('SELECT intent FROM user_intents WHERE user_id = ?').all(row.id) as any[]
    ).map((i) => normalizeIntent(i.intent)).filter((i): i is string => Boolean(i));

    const loc = sqlite.prepare('SELECT * FROM user_locations WHERE user_id = ?').get(row.id) as any;

    return this.mapUserRow(row, photos, interests, intents, loc);
  }

  private mapUserRow(row: any, photos: string[], interests: string[], intents: string[], loc: any): User {
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      phone: row.phone,
      passwordHash: row.password_hash,
      dateOfBirth: row.date_of_birth,
      gender: row.gender,
      bio: row.bio,
      occupation: row.occupation,
      education: row.education,
      relationshipGoal: row.relationship_goal,
      avatar: photos[0] || (isProfilePhotoRef(row.avatar) ? row.avatar : ''),
      photos,
      interests,
      intents,
      verificationStatus: row.verification_status as VerificationStatus,
      isVerified: row.verification_status === 'verified',
      onboardingFinishedAt: row.onboarding_finished_at ?? null,
      termsVersion: row.terms_version ?? null,
      termsAcceptedAt: row.terms_accepted_at ?? null,
      phoneVerified: Boolean(row.phone_verified),
      twoFactorEnabled: Boolean(row.two_factor_enabled),
      accountStatus: row.account_status,
      profileVisible: Boolean(row.profile_visible),
      discoveryRadiusKm: row.discovery_radius_km,
      location: loc
        ? {
            name: loc.name,
            latitude: loc.latitude,
            longitude: loc.longitude,
            source: loc.source,
            updatedAt: loc.updated_at,
          }
        : null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  /**
   * Hydrates a page of user rows with one query per related table instead of
   * four per user. List endpoints use this so the work per request stays flat
   * as the user table grows.
   */
  private hydrateUsers(rows: any[]): User[] {
    if (!rows.length) return [];
    const ids = rows.map((row) => String(row.id));
    const placeholders = ids.map(() => '?').join(', ');
    const photos = new Map<string, string[]>();
    const interests = new Map<string, string[]>();
    const intents = new Map<string, string[]>();
    const locations = new Map<string, any>();

    for (const photo of sqlite
      .prepare(`SELECT user_id, url FROM profile_photos WHERE user_id IN (${placeholders}) ORDER BY display_order ASC`)
      .all(...ids) as any[]) {
      if (!isProfilePhotoRef(photo.url)) continue;
      const list = photos.get(photo.user_id) ?? [];
      list.push(photo.url);
      photos.set(photo.user_id, list);
    }
    for (const item of sqlite
      .prepare(`SELECT user_id, interest FROM user_interests WHERE user_id IN (${placeholders})`)
      .all(...ids) as any[]) {
      const list = interests.get(item.user_id) ?? [];
      list.push(item.interest);
      interests.set(item.user_id, list);
    }
    for (const item of sqlite
      .prepare(`SELECT user_id, intent FROM user_intents WHERE user_id IN (${placeholders})`)
      .all(...ids) as any[]) {
      const normalized = normalizeIntent(item.intent);
      if (!normalized) continue;
      const list = intents.get(item.user_id) ?? [];
      list.push(normalized);
      intents.set(item.user_id, list);
    }
    for (const location of sqlite
      .prepare(`SELECT * FROM user_locations WHERE user_id IN (${placeholders})`)
      .all(...ids) as any[]) {
      locations.set(location.user_id, location);
    }

    return rows.map((row) => this.mapUserRow(
      row,
      photos.get(String(row.id)) ?? [],
      interests.get(String(row.id)) ?? [],
      intents.get(String(row.id)) ?? [],
      locations.get(String(row.id)) ?? null
    ));
  }

  public updateUser(id: string, updates: Partial<User>): User | null {
    const existing = this.findUserById(id);
    if (!existing) return null;

    const updated = { ...existing, ...updates, isVerified: existing.isVerified, verificationStatus: existing.verificationStatus, updatedAt: new Date().toISOString() };

    sqlite
      .prepare(`
      UPDATE users SET
        name = ?, email = ?, phone = ?, date_of_birth = ?, gender = ?,
        bio = ?, occupation = ?, education = ?, relationship_goal = ?,
        avatar = ?, account_status = ?, two_factor_enabled = ?,
        phone_verified = ?, updated_at = ?
      WHERE id = ?
    `)
      .run(
        updated.name,
        updated.email || null,
        updated.phone || null,
        updated.dateOfBirth || null,
        updated.gender || '',
        updated.bio || '',
        updated.occupation || '',
        updated.education || '',
        updated.relationshipGoal || '',
        updated.avatar || '',
        updated.accountStatus || 'active',
        updated.twoFactorEnabled ? 1 : 0,
        updated.phoneVerified ? 1 : 0,
        updated.updatedAt,
        id
      );

    if (updates.photos !== undefined) {
      this.setUserPhotos(id, updates.photos);
    }
    if (updates.interests !== undefined) {
      this.setUserInterests(id, updates.interests);
    }
    if (updates.intents !== undefined) {
      this.setUserIntents(id, updates.intents);
    }
    if (updates.location) {
      this.setUserLocation(id, updates.location.name, updates.location.latitude, updates.location.longitude);
    }

    if (isSupabaseConfigured() && supabase) {
      supabase
        .from('profiles')
        .update({
          display_name: updated.name,
          phone: updated.phone || null,
          email: updated.email || null,
          date_of_birth: updated.dateOfBirth,
          gender: updated.gender,
          bio: updated.bio,
          occupation: updated.occupation,
          education: updated.education,
          relationship_goal: updated.relationshipGoal,
          avatar_path: updated.avatar,
          two_factor_enabled: updated.twoFactorEnabled,
          phone_verified: updated.phoneVerified,
          updated_at: updated.updatedAt,
        })
        .eq('id', id)
        .then(() => {});
    }

    return this.findUserById(id) || null;
  }

  public setUserPhotos(userId: string, photoUrls: string[]) {
    sqlite.prepare('DELETE FROM profile_photos WHERE user_id = ?').run(userId);
    const stmt = sqlite.prepare(
      'INSERT INTO profile_photos (id, user_id, url, display_order, created_at) VALUES (?, ?, ?, ?, ?)'
    );
    const now = new Date().toISOString();
    photoUrls.forEach((url, idx) => {
      stmt.run(uuidv4(), userId, url, idx, now);
    });

    if (photoUrls.length > 0) {
      sqlite.prepare('UPDATE users SET avatar = ? WHERE id = ?').run(photoUrls[0], userId);
    }

    if (isSupabaseConfigured() && supabase) {
      supabase.from('profile_photos').delete().eq('user_id', userId).then(() => {
        const records = photoUrls.map((url, idx) => ({
          user_id: userId,
          storage_path: url,
          display_order: idx,
          is_primary: idx === 0,
        }));
        if (records.length > 0 && supabase) supabase.from('profile_photos').insert(records);
      });
    }
  }

  public setUserInterests(userId: string, interests: string[]) {
    sqlite.prepare('DELETE FROM user_interests WHERE user_id = ?').run(userId);
    const stmt = sqlite.prepare('INSERT INTO user_interests (user_id, interest) VALUES (?, ?)');
    interests.forEach((item) => {
      stmt.run(userId, item);
    });
  }

  public setUserIntents(userId: string, intents: string[]) {
    sqlite.prepare('DELETE FROM user_intents WHERE user_id = ?').run(userId);
    const stmt = sqlite.prepare('INSERT INTO user_intents (user_id, intent) VALUES (?, ?)');
    intents.forEach((item) => {
      stmt.run(userId, item);
    });
  }

  public setUserLocation(userId: string, name: string, lat?: number, lng?: number, source: LocationSource = 'manual') {
    sqlite.prepare('INSERT INTO user_locations (user_id, name, latitude, longitude, updated_at, source) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET name=excluded.name, latitude=excluded.latitude, longitude=excluded.longitude, updated_at=excluded.updated_at, source=excluded.source')
      .run(userId, name, lat ?? null, lng ?? null, new Date().toISOString(), source);
    this.cancelTalkNowSession(userId);
  }

  public clearUserLocation(userId: string) {
    sqlite.prepare('DELETE FROM user_locations WHERE user_id = ?').run(userId);
    this.cancelTalkNowSession(userId);
  }

  public setDiscoveryPreferences(userId: string, profileVisible?: boolean, radius?: number) {
    sqlite.prepare('UPDATE users SET profile_visible=COALESCE(?, profile_visible), discovery_radius_km=COALESCE(?, discovery_radius_km) WHERE id=?')
      .run(profileVisible === undefined ? null : Number(profileVisible), radius ?? null, userId);
    if (profileVisible === false) this.cancelTalkNowSession(userId);
    return this.findUserById(userId);
  }

  /**
   * Discovery candidates, most recently updated first and bounded so a single
   * request can never hydrate the whole user table.
   */
  public getActiveUsersForDiscovery(excludeId?: string, limit = DISCOVERY_CANDIDATE_LIMIT): User[] {
    let query = "SELECT * FROM users WHERE account_status = 'active' AND profile_visible = 1";
    const params: any[] = [];
    if (excludeId) {
      query += ` AND id != ? AND id NOT IN (
        SELECT blocked_id FROM blocks WHERE blocker_id = ?
        UNION
        SELECT blocker_id FROM blocks WHERE blocked_id = ?
      )`;
      params.push(excludeId, excludeId, excludeId);
    }
    query += ' ORDER BY updated_at DESC LIMIT ?';
    params.push(Math.max(1, Math.min(limit, DISCOVERY_CANDIDATE_LIMIT)));
    const rows = sqlite.prepare(query).all(...params) as any[];
    return this.hydrateUsers(rows).filter((user) => getOnboardingProgress(user).completed);
  }

  public getAllActiveUsers(excludeId?: string): User[] {
    return this.getActiveUsersForDiscovery(excludeId);
  }

  /** Active Talk Now topics for a page of users, resolved in one query. */
  public getActiveTalkNowTopics(userIds: string[]): Map<string, string> {
    const topics = new Map<string, string>();
    if (!userIds.length) return topics;
    const placeholders = userIds.map(() => '?').join(', ');
    const rows = sqlite.prepare(`
      SELECT user_id, topic FROM talk_now_sessions
      WHERE status = 'searching' AND expires_at > ? AND user_id IN (${placeholders})
      ORDER BY started_at ASC
    `).all(new Date().toISOString(), ...userIds) as any[];
    for (const row of rows) if (!topics.has(row.user_id)) topics.set(row.user_id, row.topic);
    return topics;
  }

  public createTalkNowSession(session: TalkNowSession): TalkNowSession {
    sqlite
      .prepare("UPDATE talk_now_sessions SET status = 'cancelled' WHERE user_id = ? AND status = 'searching'")
      .run(session.userId);

    sqlite
      .prepare(`
      INSERT INTO talk_now_sessions (id, user_id, topic, status, latitude, longitude, started_at, expires_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)
      .run(
        session.id,
        session.userId,
        session.topic,
        session.status,
        session.latitude ?? null,
        session.longitude ?? null,
        session.startedAt,
        session.expiresAt
      );

    if (isSupabaseConfigured() && supabase) {
      supabase.from('talk_now_sessions').insert({
        id: session.id,
        user_id: session.userId,
        intent: 'General',
        topic: session.topic,
        status: session.status,
        started_at: session.startedAt,
        expires_at: session.expiresAt,
      }).then(() => {});
    }

    return session;
  }

  public getActiveSession(userId: string): TalkNowSession | undefined {
    const row = sqlite
      .prepare(`
      SELECT * FROM talk_now_sessions
      WHERE user_id = ? AND status = 'searching' AND expires_at > ?
      ORDER BY started_at DESC LIMIT 1
    `)
      .get(userId, new Date().toISOString()) as any;

    if (!row) return undefined;
    return {
      id: row.id,
      userId: row.user_id,
      topic: row.topic,
      status: row.status,
      latitude: row.latitude,
      longitude: row.longitude,
      startedAt: row.started_at,
      expiresAt: row.expires_at,
      matchedAt: row.matched_at,
    };
  }

  public cancelTalkNowSession(userId: string): boolean {
    const info = sqlite
      .prepare("UPDATE talk_now_sessions SET status = 'cancelled' WHERE user_id = ? AND status = 'searching'")
      .run(userId);
    return info.changes > 0;
  }

  public findTalkNowMatch(userId: string, topic: string): { candidate: User; candidateSessionId: string; distance: number } | null {
    const user = this.findUserById(userId);
    const origin = freshCoordinates(user?.location);
    if (!user || !origin || !user.profileVisible || !getOnboardingProgress(user).completed) return null;
    const now = new Date().toISOString();
    const normalizedTopic = topic.toLowerCase();

    const otherSessions = sqlite
      .prepare(`
      SELECT s.id, s.user_id, s.topic FROM talk_now_sessions s
      JOIN users u ON s.user_id = u.id
      WHERE s.user_id != ?
        AND s.status = 'searching'
        AND s.expires_at > ?
        AND u.account_status = 'active'
        AND u.profile_visible = 1
        AND s.user_id NOT IN (
          SELECT blocked_id FROM blocks WHERE blocker_id = ?
          UNION
          SELECT blocker_id FROM blocks WHERE blocked_id = ?
        )
      ORDER BY s.started_at ASC
    `)
      .all(userId, now, userId, userId) as any[];

    for (const s of otherSessions) {
      const sTopic = s.topic.toLowerCase();
      if (normalizedTopic === 'general' || sTopic === 'general' || sTopic === normalizedTopic) {
        const candidate = this.findUserById(s.user_id);
        const coordinates = freshCoordinates(candidate?.location);
        if (!candidate || !coordinates || !getOnboardingProgress(candidate).completed) continue;
        const distance = distanceKm(origin, coordinates);
        if (distance <= Math.min(user.discoveryRadiusKm ?? DEFAULT_RADIUS, candidate.discoveryRadiusKm ?? DEFAULT_RADIUS)) {
          return { candidate, candidateSessionId: s.id, distance };
        }
      }
    }

    return null;
  }

  public createMatch(userAId: string, userBId: string, topic: string): Match {
    const existing = sqlite
      .prepare(`
      SELECT * FROM matches
      WHERE status = 'active'
        AND ((user_a_id = ? AND user_b_id = ?) OR (user_a_id = ? AND user_b_id = ?))
      LIMIT 1
    `)
      .get(userAId, userBId, userBId, userAId) as any;

    if (existing) {
      return {
        id: existing.id,
        userAId: existing.user_a_id,
        userBId: existing.user_b_id,
        topic: existing.topic,
        status: existing.status,
        createdAt: existing.created_at,
      };
    }

    const id = uuidv4();
    const now = new Date().toISOString();
    sqlite
      .prepare('INSERT INTO matches (id, user_a_id, user_b_id, topic, status, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(id, userAId, userBId, topic, 'active', now);

    if (isSupabaseConfigured() && supabase) {
      const uA = userAId < userBId ? userAId : userBId;
      const uB = userAId < userBId ? userBId : userAId;
      supabase.from('matches').insert({
        id,
        user_a_id: uA,
        user_b_id: uB,
        topic,
        status: 'active',
        created_at: now,
      }).then(() => {
        if (supabase) {
          supabase.from('conversations').insert({
            id: uuidv4(),
            match_id: id,
            created_at: now,
          }).then(() => {});
        }
      });
    }

    return { id, userAId, userBId, topic, status: 'active', createdAt: now };
  }

  public getMatchesForUser(userId: string): Match[] {
    const rows = sqlite
      .prepare("SELECT * FROM matches WHERE status = 'active' AND (user_a_id = ? OR user_b_id = ?) ORDER BY created_at DESC")
      .all(userId, userId) as any[];

    return rows.map((r) => ({
      id: r.id,
      userAId: r.user_a_id,
      userBId: r.user_b_id,
      topic: r.topic,
      status: r.status,
      createdAt: r.created_at,
    }));
  }

  public findMatchById(matchId: string): Match | undefined {
    const r = sqlite.prepare('SELECT * FROM matches WHERE id = ?').get(matchId) as any;
    if (!r) return undefined;
    return {
      id: r.id,
      userAId: r.user_a_id,
      userBId: r.user_b_id,
      topic: r.topic,
      status: r.status,
      createdAt: r.created_at,
    };
  }

  public hasBlockBetween(firstId: string, secondId: string): boolean {
    return !!sqlite.prepare(`SELECT 1 FROM blocks
      WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)`)
      .get(firstId, secondId, secondId, firstId);
  }

  public getConversationPeer(matchId: string, userId: string): string | null {
    const match = this.findMatchById(matchId);
    if (!match || match.status !== 'active') return null;
    const peerId = match.userAId === userId ? match.userBId :
      match.userBId === userId ? match.userAId : null;
    if (!peerId || this.hasBlockBetween(userId, peerId)) return null;
    const peer = this.findUserById(peerId);
    return peer?.accountStatus === 'active' && getOnboardingProgress(peer).completed ? peerId : null;
  }

  public canStartConversation(userId: string, peerId: string): boolean {
    if (userId === peerId || this.hasBlockBetween(userId, peerId)) return false;
    const user = this.findUserById(userId);
    const peer = this.findUserById(peerId);
    if (!user || !peer || peer.accountStatus !== 'active' || !peer.profileVisible ||
        !getOnboardingProgress(user).completed || !getOnboardingProgress(peer).completed) return false;
    const origin = freshCoordinates(user.location);
    const destination = freshCoordinates(peer.location);
    return Boolean(origin && destination && distanceKm(origin, destination) <=
      Math.min(user.discoveryRadiusKm ?? DEFAULT_RADIUS, peer.discoveryRadiusKm ?? DEFAULT_RADIUS));
  }

  public endMatch(matchId: string): boolean {
    const info = sqlite.prepare("UPDATE matches SET status = 'ended' WHERE id = ?").run(matchId);
    sqlite.prepare("UPDATE meet_proposals SET status = 'CANCELLED' WHERE match_id = ? AND status = 'PENDING'").run(matchId);
    return info.changes > 0;
  }

  public createMessage(matchId: string, senderId: string, content: string, clientMessageId?: string): Message {
    if (clientMessageId) {
      const existing = sqlite.prepare(`SELECT * FROM messages
        WHERE match_id = ? AND sender_id = ? AND client_message_id = ?`)
        .get(matchId, senderId, clientMessageId);
      if (existing) return this.mapMessage(existing);
    }
    const id = uuidv4();
    const now = new Date().toISOString();
    sqlite
      .prepare('INSERT INTO messages (id, match_id, sender_id, content, created_at, client_message_id) VALUES (?, ?, ?, ?, ?, ?)')
      .run(id, matchId, senderId, content, now, clientMessageId ?? null);

    if (isSupabaseConfigured() && supabase) {
      supabase.from('conversations').select('id').eq('match_id', matchId).limit(1).then(({ data }) => {
        const conversationId = data && data[0] ? data[0].id : matchId;
        if (supabase) {
          supabase.from('messages').insert({
            id,
            conversation_id: conversationId,
            sender_id: senderId,
            body: content,
            created_at: now,
          }).then(() => {});
        }
      });
    }

    return { id, matchId, senderId, content, createdAt: now, clientMessageId };
  }

  public getMessagesForMatch(matchId: string, limit = 50): Message[] {
    return sqlite.prepare(`SELECT * FROM messages WHERE match_id = ?
      ORDER BY created_at DESC, rowid DESC LIMIT ?`)
      .all(matchId, limit).reverse().map((row) => this.mapMessage(row));
  }

  private mapMessage(row: any): Message {
    return {
      id: row.id,
      matchId: row.match_id,
      senderId: row.sender_id,
      content: row.content,
      createdAt: row.created_at,
      clientMessageId: row.client_message_id ?? undefined,
      deliveredAt: row.delivered_at ?? undefined,
    };
  }

  public countMessages(matchId: string): number {
    const row = sqlite.prepare('SELECT COUNT(*) AS total FROM messages WHERE match_id = ?').get(matchId) as { total: number } | undefined;
    return Number(row?.total ?? 0);
  }

  public getLastMessageForMatch(matchId: string): Message | undefined {
    const row = sqlite.prepare('SELECT * FROM messages WHERE match_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1').get(matchId);
    return row ? this.mapMessage(row) : undefined;
  }

  public markMessageDelivered(matchId: string, messageId: string, senderId: string): Message | null {
    sqlite.prepare(`UPDATE messages SET delivered_at = ?
      WHERE id = ? AND match_id = ? AND sender_id = ? AND delivered_at IS NULL`)
      .run(new Date().toISOString(), messageId, matchId, senderId);
    const row = sqlite.prepare('SELECT * FROM messages WHERE id = ? AND match_id = ? AND sender_id = ?')
      .get(messageId, matchId, senderId);
    return row ? this.mapMessage(row) : null;
  }

  public createMeetProposal(proposal: MeetProposal): MeetProposal {
    sqlite
      .prepare(`
      INSERT INTO meet_proposals (id, match_id, proposed_by, recipient_id, place, date, time, note, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
      .run(
        proposal.id,
        proposal.matchId,
        proposal.proposedBy,
        proposal.recipientId,
        proposal.place,
        proposal.date,
        proposal.time,
        proposal.note || '',
        proposal.status || 'PENDING',
        proposal.createdAt
      );

    return proposal;
  }

  public getMeetProposalsForMatch(matchId: string): MeetProposal[] {
    return sqlite.prepare('SELECT * FROM meet_proposals WHERE match_id = ? ORDER BY created_at DESC')
      .all(matchId).map((row) => this.mapMeetProposal(row));
  }

  private mapMeetProposal(row: any): MeetProposal {
    return {
      id: row.id, matchId: row.match_id, proposedBy: row.proposed_by, recipientId: row.recipient_id,
      place: row.place, date: row.date, time: row.time, note: row.note, status: row.status,
      createdAt: row.created_at,
    };
  }

  public updateMeetProposal(matchId: string, proposalId: string, actorId: string, status: Exclude<MeetProposal['status'], 'PENDING'>): MeetProposal | null {
    const ownerColumn = status === 'CANCELLED' ? 'proposed_by' : 'recipient_id';
    const proposal = sqlite.prepare(`SELECT * FROM meet_proposals
      WHERE id = ? AND match_id = ? AND ${ownerColumn} = ?`).get(proposalId, matchId, actorId);
    if (!proposal) return null;
    if (proposal.status === status) return this.mapMeetProposal(proposal);
    const updated = sqlite.prepare(`UPDATE meet_proposals SET status = ?
      WHERE id = ? AND match_id = ? AND ${ownerColumn} = ? AND status = 'PENDING' RETURNING *`)
      .get(status, proposalId, matchId, actorId);
    return updated ? this.mapMeetProposal(updated) : null;
  }

  public blockUser(blockerId: string, blockedId: string) {
    const now = new Date().toISOString();
    sqlite.exec('BEGIN IMMEDIATE');
    try {
      sqlite.prepare('INSERT OR IGNORE INTO blocks (id, blocker_id, blocked_id, created_at) VALUES (?, ?, ?, ?)')
        .run(uuidv4(), blockerId, blockedId, now);
      sqlite.prepare(`UPDATE matches SET status = 'ended' WHERE status = 'active'
        AND ((user_a_id = ? AND user_b_id = ?) OR (user_a_id = ? AND user_b_id = ?))`)
        .run(blockerId, blockedId, blockedId, blockerId);
      sqlite.prepare(`UPDATE meet_proposals SET status = 'CANCELLED' WHERE status = 'PENDING'
        AND ((proposed_by = ? AND recipient_id = ?) OR (proposed_by = ? AND recipient_id = ?))`)
        .run(blockerId, blockedId, blockedId, blockerId);
      sqlite.exec('COMMIT');
    } catch (error) {
      sqlite.exec('ROLLBACK');
      throw error;
    }
  }

  public unblockUser(blockerId: string, blockedId: string) {
    sqlite.prepare('DELETE FROM blocks WHERE blocker_id = ? AND blocked_id = ?').run(blockerId, blockedId);
  }

  public getBlockedUsers(blockerId: string): Array<{ id: string; name: string }> {
    return sqlite.prepare(`SELECT u.id, u.name FROM blocks b JOIN users u ON u.id = b.blocked_id
      WHERE b.blocker_id = ? ORDER BY b.created_at DESC`).all(blockerId) as Array<{ id: string; name: string }>;
  }

  public createPost(userId: string, caption: string, mediaUrl: string) {
    const id = `post_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const now = new Date().toISOString();
    sqlite.prepare('INSERT INTO posts (id, user_id, caption, media_url, likes_count, created_at) VALUES (?, ?, ?, ?, 0, ?)').run(
      id,
      userId,
      caption,
      mediaUrl,
      now
    );
    return id;
  }

  public toggleLike(postId: string, userId: string): boolean {
    const exists = sqlite.prepare('SELECT 1 FROM post_likes WHERE post_id = ? AND user_id = ?').get(postId, userId);
    if (exists) {
      sqlite.prepare('DELETE FROM post_likes WHERE post_id = ? AND user_id = ?').run(postId, userId);
      sqlite.prepare('UPDATE posts SET likes_count = MAX(0, likes_count - 1) WHERE id = ?').run(postId);
      return false;
    } else {
      sqlite.prepare('INSERT INTO post_likes (post_id, user_id) VALUES (?, ?)').run(postId, userId);
      sqlite.prepare('UPDATE posts SET likes_count = likes_count + 1 WHERE id = ?').run(postId);
      return true;
    }
  }

  public getFeed(currentUserId?: string): FeedPost[] {
    const rows = sqlite
      .prepare('SELECT p.*, u.name, u.avatar, u.date_of_birth, u.bio, u.verification_status FROM posts p JOIN users u ON p.user_id = u.id ORDER BY p.created_at DESC LIMIT 30')
      .all() as any[];

    return rows.map((r) => {
      let likedByMe = false;
      if (currentUserId) {
        likedByMe = Boolean(
          sqlite.prepare('SELECT 1 FROM post_likes WHERE post_id = ? AND user_id = ?').get(r.id, currentUserId)
        );
      }

      return {
        id: r.id,
        userId: r.user_id,
        caption: r.caption,
        visibility: 'PUBLIC',
        createdAt: r.created_at,
        media: [{ id: `m_${r.id}`, url: r.media_url, position: 1 }],
        user: {
          id: r.user_id,
          name: r.name,
          age: getAge(r.date_of_birth) ?? 0,
          avatar: r.avatar,
          bio: r.bio,
          verificationStatus: r.verification_status,
          isVerified: r.verification_status === 'verified',
        },
        likeCount: r.likes_count,
        commentCount: 0,
        likedByMe,
      };
    });
  }

  public createStory(userId: string, mediaUrl: string) {
    const id = `story_${Date.now()}`;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
    sqlite.prepare('INSERT INTO stories (id, user_id, media_url, expires_at, created_at) VALUES (?, ?, ?, ?, ?)').run(
      id,
      userId,
      mediaUrl,
      expiresAt,
      now.toISOString()
    );
  }

  public getStories() {
    const rows = sqlite
      .prepare(`
      SELECT s.*, u.name, u.avatar, u.verification_status
      FROM stories s
      JOIN users u ON s.user_id = u.id
      WHERE s.expires_at > ?
      ORDER BY s.created_at DESC
    `)
      .all() as any[];

    const groups = new Map<string, any>();
    for (const r of rows) {
      if (!groups.has(r.user_id)) {
        groups.set(r.user_id, {
          user: {
            id: r.user_id,
            name: r.name,
            avatar: r.avatar,
            isVerified: r.verification_status === 'verified',
          },
          stories: [],
        });
      }
      groups.get(r.user_id).stories.push({
        id: r.id,
        mediaUrl: r.media_url,
        createdAt: r.created_at,
        expiresAt: r.expires_at,
        viewCount: 1,
        viewedByMe: false,
      });
    }

    return Array.from(groups.values());
  }

  // --- Terms acceptance -------------------------------------------------
  public acceptTerms(userId: string, version: string): User | null {
    const stamp = new Date().toISOString();
    sqlite.prepare('UPDATE users SET terms_version = ?, terms_accepted_at = ?, updated_at = ? WHERE id = ?')
      .run(version, stamp, stamp, userId);
    return this.findUserById(userId) ?? null;
  }

  // --- Reports ----------------------------------------------------------
  public createReport(input: {
    reporterId: string;
    reportedUserId: string;
    matchId?: string | null;
    messageId?: string | null;
    reason: string;
    details?: string;
  }): string {
    const id = uuidv4();
    sqlite.prepare(`INSERT INTO reports (id, reporter_id, reported_user_id, match_id, message_id, reason, details, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?)`)
      .run(id, input.reporterId, input.reportedUserId, input.matchId ?? null, input.messageId ?? null,
        input.reason, (input.details ?? '').slice(0, 1000), new Date().toISOString());
    return id;
  }

  public findMessageById(messageId: string): Message | undefined {
    const row = sqlite.prepare('SELECT * FROM messages WHERE id = ?').get(messageId);
    return row ? this.mapMessage(row) : undefined;
  }

  public getOpenReportCount(): number {
    const row = sqlite.prepare("SELECT COUNT(*) AS total FROM reports WHERE status = 'open'").get() as { total: number } | undefined;
    return Number(row?.total ?? 0);
  }

  // --- Push tokens and notification preferences -------------------------
  public addPushToken(userId: string, token: string, platform: string): void {
    const now = new Date().toISOString();
    sqlite.prepare(`INSERT INTO push_tokens (id, user_id, token, platform, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, token) DO UPDATE SET platform = excluded.platform, updated_at = excluded.updated_at`)
      .run(uuidv4(), userId, token, platform.slice(0, 20), now, now);
  }

  public removePushToken(userId: string, token: string): void {
    sqlite.prepare('DELETE FROM push_tokens WHERE user_id = ? AND token = ?').run(userId, token);
  }

  public removePushTokenValue(token: string): void {
    sqlite.prepare('DELETE FROM push_tokens WHERE token = ?').run(token);
  }

  public getPushTokens(userId: string): string[] {
    return (sqlite.prepare('SELECT token FROM push_tokens WHERE user_id = ?').all(userId) as { token: string }[])
      .map((row) => row.token);
  }

  public getNotificationPrefs(userId: string): { newMatches: boolean; newMessages: boolean; talkNow: boolean } {
    const row = sqlite.prepare('SELECT * FROM notification_prefs WHERE user_id = ?').get(userId) as
      { new_matches: number; new_messages: number; talk_now: number } | undefined;
    return {
      newMatches: row ? Boolean(row.new_matches) : true,
      newMessages: row ? Boolean(row.new_messages) : true,
      talkNow: row ? Boolean(row.talk_now) : true,
    };
  }

  public setNotificationPrefs(
    userId: string,
    updates: { newMatches?: boolean; newMessages?: boolean; talkNow?: boolean }
  ): { newMatches: boolean; newMessages: boolean; talkNow: boolean } {
    const current = this.getNotificationPrefs(userId);
    const next = {
      newMatches: updates.newMatches ?? current.newMatches,
      newMessages: updates.newMessages ?? current.newMessages,
      talkNow: updates.talkNow ?? current.talkNow,
    };
    sqlite.prepare(`INSERT INTO notification_prefs (user_id, new_matches, new_messages, talk_now, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET new_matches = excluded.new_matches,
        new_messages = excluded.new_messages, talk_now = excluded.talk_now, updated_at = excluded.updated_at`)
      .run(userId, next.newMatches ? 1 : 0, next.newMessages ? 1 : 0, next.talkNow ? 1 : 0, new Date().toISOString());
    return next;
  }

  // --- Account deletion -------------------------------------------------
  /**
   * Removes the account and everything attached to it. Reports the user filed
   * and reports filed against the user are removed too, because they contain
   * the account identifier and the flagged content.
   */
  public deleteAccount(userId: string): boolean {
    const user = this.findUserById(userId);
    if (!user) return false;
    sqlite.exec('BEGIN IMMEDIATE');
    try {
      sqlite.prepare('DELETE FROM reports WHERE reporter_id = ? OR reported_user_id = ?').run(userId, userId);
      if (user.email) sqlite.prepare('DELETE FROM otps WHERE phone = ?').run(user.email.trim().toLowerCase());
      const result = sqlite.prepare('DELETE FROM users WHERE id = ?').run(userId);
      sqlite.exec('COMMIT');
      return result.changes > 0;
    } catch (error) {
      sqlite.exec('ROLLBACK');
      throw error;
    }
  }

  public deleteAccountByEmail(email: string): boolean {
    const user = this.findUserByEmail(email.trim().toLowerCase());
    if (!user) return false;
    return this.deleteAccount(user.id);
  }

  // --- Public deletion requests ----------------------------------------
  public createDeletionRequest(email: string, tokenHash: string, reason: string, ttlMinutes = 60): { id: string; expiresAt: string } {
    const id = uuidv4();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + ttlMinutes * 60_000).toISOString();
    sqlite.prepare(`INSERT INTO deletion_requests (id, email, token_hash, reason, status, created_at, expires_at)
      VALUES (?, ?, ?, ?, 'pending', ?, ?)`)
      .run(id, email.trim().toLowerCase(), tokenHash, (reason ?? '').slice(0, 500), now.toISOString(), expiresAt);
    return { id, expiresAt };
  }

  public findDeletionRequestByTokenHash(tokenHash: string):
    { id: string; email: string; status: string; expires_at: string } | undefined {
    return sqlite.prepare('SELECT id, email, status, expires_at FROM deletion_requests WHERE token_hash = ?')
      .get(tokenHash) as { id: string; email: string; status: string; expires_at: string } | undefined;
  }

  public confirmDeletionRequest(id: string): void {
    sqlite.prepare("UPDATE deletion_requests SET status = 'confirmed', confirmed_at = ? WHERE id = ?")
      .run(new Date().toISOString(), id);
  }
}

export const db = new DatabaseStore();
