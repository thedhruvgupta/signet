import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { closeSync, constants, fchmodSync, fstatSync, lstatSync, mkdirSync, openSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { InputError, text } from './input.ts';

const maxTracks = 50;
const maxSessionMs = 2 * 60 * 60 * 1000;
const inviteToken = /^([\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})\.([\w-]{43})$/;

type Album = { id: string; title: string; artist: string };
type Track = { id: string; title: string };
type Invite = {
  id: string;
  recipient: string;
  limit: number;
  remaining: number;
  expiresAt: number;
  revoked: boolean;
};
type InviteRow = Omit<Invite, 'revoked'> & { revoked: 0 | 1 };
type ListeningRow = Pick<InviteRow, 'id' | 'remaining' | 'expiresAt' | 'revoked'> & {
  albumId: string;
  title: string;
  artist: string;
  secretHash: Uint8Array;
  activeDevice: string | null;
  activeUntil: number | null;
  activeSession: string | null;
};

function hashSecret(secret: string) {
  return createHash('sha256').update(secret).digest();
}

export class PreviewStore {
  readonly directory: string;
  private readonly db: DatabaseSync;
  private readonly now: () => number;

  constructor(directory: string, now: () => number = Date.now) {
    this.directory = directory;
    this.now = now;
    const storagePath = resolve(directory);
    mkdirSync(storagePath, { recursive: true, mode: 0o700 });
    const storage = lstatSync(storagePath);
    const user = process.getuid?.();
    if (!storage.isDirectory() || (storage.mode & 0o777) !== 0o700 || (user !== undefined && storage.uid !== user)) {
      throw new Error('Set the preview directory to a dedicated folder owned by the server user with mode 0700');
    }

    const path = join(storagePath, 'previews.sqlite');
    const file = openSync(path, constants.O_CREAT | constants.O_RDWR | constants.O_NOFOLLOW, 0o600);
    try {
      const database = fstatSync(file);
      if (!database.isFile() || database.nlink !== 1 || (user !== undefined && database.uid !== user)) {
        throw new Error('Preview database must be a private regular file owned by the server user');
      }
      fchmodSync(file, 0o600);
    } finally {
      closeSync(file);
    }

    this.db = new DatabaseSync(path, { enableForeignKeyConstraints: true, timeout: 3000 });
    try {
      this.transaction(() => {
        this.db.exec(`
        CREATE TABLE IF NOT EXISTS albums (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          artist TEXT NOT NULL
        ) STRICT;
        CREATE TABLE IF NOT EXISTS tracks (
          id TEXT PRIMARY KEY,
          album_id TEXT NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
          title TEXT NOT NULL
        ) STRICT;
        CREATE INDEX IF NOT EXISTS tracks_album ON tracks(album_id);
        CREATE TABLE IF NOT EXISTS invites (
          id TEXT PRIMARY KEY,
          album_id TEXT NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
          secret_hash BLOB NOT NULL CHECK (length(secret_hash) = 32),
          recipient TEXT NOT NULL,
          session_limit INTEGER NOT NULL CHECK (session_limit > 0),
          remaining INTEGER NOT NULL CHECK (remaining BETWEEN 0 AND session_limit),
          expires_at INTEGER NOT NULL CHECK (expires_at > 0),
          revoked INTEGER NOT NULL DEFAULT 0 CHECK (revoked IN (0, 1)),
          active_device TEXT,
          active_until INTEGER CHECK (active_until <= expires_at),
          active_session TEXT,
          CHECK ((active_device IS NULL) = (active_until IS NULL))
        ) STRICT;
        CREATE INDEX IF NOT EXISTS invites_album ON invites(album_id);
        CREATE TABLE IF NOT EXISTS media_cleanup (
          id TEXT PRIMARY KEY,
          due_at INTEGER NOT NULL
        ) STRICT;
        `);
        if (!this.db.prepare('PRAGMA table_info(invites)').all().some(column => column.name === 'active_session')) {
          this.db.exec(`
            ALTER TABLE invites ADD COLUMN active_session TEXT;
            UPDATE invites SET active_session = lower(hex(randomblob(16))) WHERE active_device IS NOT NULL;
          `);
        }
      });
    } catch (error) {
      this.db.close();
      throw error;
    }
  }

  list() {
    const albums = this.db.prepare('SELECT id, title, artist FROM albums ORDER BY rowid').all() as Album[];
    const invites = this.db.prepare(`
      SELECT id, recipient, session_limit AS "limit", remaining, expires_at AS expiresAt, revoked
      FROM invites WHERE album_id = ? ORDER BY rowid
    `);
    return albums.map(album => ({
      ...album,
      tracks: this.tracks(album.id),
      invites: (invites.all(album.id) as InviteRow[]).map(invite => ({ ...invite, revoked: invite.revoked === 1 })),
    }));
  }

  createAlbum(title: string, artist: string): Album {
    const album = { id: randomUUID(), title: text(title, 'Album title').trim(), artist: text(artist, 'Artist').trim() };
    this.db.prepare('INSERT INTO albums (id, title, artist) VALUES (?, ?, ?)').run(album.id, album.title, album.artist);
    return album;
  }

  assertUploadable(albumId: string) {
    const album = this.albumState(albumId);
    if (album.sealed) throw new InputError('Album is sealed after issuing a link', 409);
    if (Number(album.trackCount) >= maxTracks) throw new InputError(`Album can contain at most ${maxTracks} tracks`, 409);
  }

  addTrack(albumId: string, trackId: string, title: string): Track {
    const track = { id: trackId, title: text(title, 'Track title').trim() };
    return this.transaction(() => {
      // The upload preflight might have run before another request issued an invite.
      this.assertUploadable(albumId);
      this.db.prepare('INSERT INTO tracks (id, album_id, title) VALUES (?, ?, ?)').run(track.id, albumId, track.title);
      this.clearCleanup(track.id);
      return track;
    });
  }

  replaceTracks(albumId: string, before: Track[], after: Track[]) {
    return this.transaction(() => {
      if (this.albumState(albumId).sealed) throw new InputError('The first listening link locked this album’s tracks.', 409);
      const current = this.tracks(albumId);
      if (current.length !== before.length || current.some((track, index) => (
        track.id !== before[index].id || track.title !== before[index].title
      ))) throw new InputError('The track list changed. Refresh the album before editing it again.', 409);

      const currentIds = new Set(current.map(({ id }) => id));
      const nextIds = new Set(after.map(({ id }) => id));
      if (nextIds.size !== after.length || after.some(({ id }) => !currentIds.has(id))) {
        throw new InputError('Use each of this album’s uploaded tracks at most once.');
      }

      const removed = current.filter(({ id }) => !nextIds.has(id)).map(({ id }) => id);
      // List and playback both follow insertion order. Replacing the ordered rows preserves track IDs and files.
      this.db.prepare('DELETE FROM tracks WHERE album_id = ?').run(albumId);
      const insert = this.db.prepare('INSERT INTO tracks (id, album_id, title) VALUES (?, ?, ?)');
      for (const track of after) insert.run(track.id, albumId, track.title);
      for (const id of removed) this.queueCleanup(id);
      return { tracks: after, removed };
    });
  }

  issue(albumId: string, recipient: string, limit: number, expiresAt: number): Invite & { token: string } {
    recipient = text(recipient, 'Recipient').trim();
    if (!Number.isSafeInteger(limit) || limit < 1) throw new InputError('Listen limit must be a positive integer');
    return this.transaction(() => {
      if (!Number.isSafeInteger(expiresAt) || expiresAt <= this.now()) {
        throw new InputError('The link must expire in the future');
      }
      if (this.albumState(albumId).trackCount === 0) {
        throw new InputError('Upload at least one track before issuing a link', 409);
      }
      const id = randomUUID();
      const secret = randomBytes(32).toString('base64url');
      this.db.prepare(`
        INSERT INTO invites (id, album_id, secret_hash, recipient, session_limit, remaining, expires_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(id, albumId, hashSecret(secret), recipient, limit, limit, expiresAt);
      return { id, token: `${id}.${secret}`, recipient, limit, remaining: limit, expiresAt, revoked: false };
    });
  }

  revoke(inviteId: string) {
    const result = this.db.prepare(`
      UPDATE invites SET revoked = 1, active_device = NULL, active_until = NULL, active_session = NULL WHERE id = ?
    `).run(inviteId);
    if (result.changes === 0) throw new InputError('Link not found', 404);
  }

  removeAlbum(albumId: string): string[] {
    return this.transaction(() => {
      const trackIds = this.tracks(albumId).map(({ id }) => id);
      if (this.db.prepare('DELETE FROM albums WHERE id = ?').run(albumId).changes === 0) {
        throw new InputError('Album not found', 404);
      }
      for (const id of trackIds) this.queueCleanup(id);
      return trackIds;
    });
  }

  queueCleanup(id: string, delayMs = 0) {
    this.db.prepare(`
      INSERT INTO media_cleanup (id, due_at) VALUES (?, ?)
      ON CONFLICT(id) DO UPDATE SET due_at = min(media_cleanup.due_at, excluded.due_at)
    `).run(id, this.now() + delayMs);
  }

  cleanupDue() {
    const pending = this.db.prepare('SELECT id FROM media_cleanup WHERE due_at <= ?').all(this.now());
    return pending.map(row => String(row.id));
  }

  clearCleanup(id: string) {
    this.db.prepare('DELETE FROM media_cleanup WHERE id = ?').run(id);
  }

  inspect(token: string, deviceHash: string) {
    const now = this.now();
    return this.listeningView(this.findInvite(token, now), deviceHash, now);
  }

  start(token: string, deviceHash: string) {
    if (!deviceHash) throw new InputError('A browser session is required', 403);
    return this.transaction(() => {
      const now = this.now();
      const invite = this.findInvite(token, now);
      if (invite.activeUntil !== null && invite.activeUntil > now) {
        if (invite.activeDevice !== deviceHash) throw new InputError('This link is playing in another browser', 409);
        return this.listeningView(invite, deviceHash, now);
      }
      if (invite.remaining === 0) throw new InputError('No listens remain on this link', 410);

      invite.activeUntil = Math.min(now + maxSessionMs, invite.expiresAt);
      invite.activeDevice = deviceHash;
      invite.activeSession = randomBytes(16).toString('hex');
      invite.remaining -= 1;
      this.db.prepare(`
        UPDATE invites SET remaining = ?, active_device = ?, active_until = ?, active_session = ? WHERE id = ?
      `).run(invite.remaining, deviceHash, invite.activeUntil, invite.activeSession, invite.id);
      return this.listeningView(invite, deviceHash, now);
    });
  }

  finish(token: string, deviceHash: string, session: string) {
    return this.transaction(() => {
      const now = this.now();
      const invite = this.findInvite(token, now);
      if (invite.activeDevice === deviceHash && invite.activeUntil !== null && invite.activeUntil > now) {
        if (invite.activeSession !== session) throw new InputError('A newer listen is active. Check the link again.', 409);
        this.db.prepare(`
          UPDATE invites SET active_device = NULL, active_until = NULL, active_session = NULL WHERE id = ?
        `).run(invite.id);
        invite.activeDevice = invite.activeUntil = invite.activeSession = null;
      }
      return this.listeningView(invite, deviceHash, now);
    });
  }

  authorizedTrack(inviteId: string, deviceHash: string, trackId: string): true {
    const now = this.now();
    const access = this.db.prepare(`
      SELECT 1 FROM invites JOIN tracks ON tracks.album_id = invites.album_id
      WHERE invites.id = ? AND tracks.id = ? AND active_device = ?
        AND revoked = 0 AND expires_at > ? AND active_until > ?
    `).get(inviteId, trackId, deviceHash, now, now);
    if (!access) throw new InputError('Track requires an active listening session', 403);
    return true;
  }

  close() {
    this.db.close();
  }

  private albumState(albumId: string) {
    const album = this.db.prepare(`
      SELECT EXISTS (SELECT 1 FROM invites WHERE album_id = albums.id) AS sealed,
        (SELECT count(*) FROM tracks WHERE album_id = albums.id) AS trackCount
      FROM albums WHERE id = ?
    `).get(albumId);
    if (!album) throw new InputError('Album not found', 404);
    return album;
  }

  private tracks(albumId: string): Track[] {
    const rows = this.db.prepare('SELECT id, title FROM tracks WHERE album_id = ? ORDER BY rowid').all(albumId) as Track[];
    return rows.map(({ id, title }) => ({ id, title }));
  }

  private findInvite(token: string, now: number): ListeningRow {
    const match = inviteToken.exec(token);
    if (!match) throw new InputError('Link not found', 404);
    const invite = this.db.prepare(`
      SELECT invites.id, album_id AS albumId, title, artist, secret_hash AS secretHash,
        remaining, expires_at AS expiresAt, revoked, active_device AS activeDevice, active_until AS activeUntil,
        active_session AS activeSession
      FROM invites JOIN albums ON albums.id = invites.album_id WHERE invites.id = ?
    `).get(match[1]) as ListeningRow | undefined;
    if (!invite || !timingSafeEqual(invite.secretHash, hashSecret(match[2]))) {
      throw new InputError('Link not found', 404);
    }
    if (invite.revoked || invite.expiresAt <= now) throw new InputError('Link is no longer available', 410);
    return invite;
  }

  private listeningView(invite: ListeningRow, deviceHash: string, now: number) {
    const { id, title, artist, expiresAt, remaining, activeDevice, activeUntil, activeSession } = invite;
    const active = activeDevice === deviceHash && activeUntil !== null && activeUntil > now;
    return {
      id, title, artist, expiresAt, remaining,
      tracks: this.tracks(invite.albumId),
      activeUntil: active ? activeUntil : null,
      session: active ? activeSession : null,
    };
  }

  private transaction<T>(action: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = action();
      this.db.exec('COMMIT');
      return result;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }
}
