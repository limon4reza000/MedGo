import { randomBytes, createHash } from "crypto";

export interface ISessionRecord {
  userId: string;
  createdAt: number;
  expiresAt: number;
  lastSeenAt: number;
}

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

// Global persistent map across hot-reloads in Next.js development.
// Server-side only session store: the opaque token handed to the client
// carries no identity or role of its own — it is purely a lookup key into
// this map, hashed before storage so a leaked server memory dump (or a log
// line) does not directly expose a usable bearer token.
const globalForSessions = globalThis as unknown as {
  medgoSessionStore?: Map<string, ISessionRecord>;
};

const sessionStore =
  globalForSessions.medgoSessionStore ?? new Map<string, ISessionRecord>();
if (process.env.NODE_ENV !== "production") {
  globalForSessions.medgoSessionStore = sessionStore;
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Creates a new high-entropy opaque session token for the given user id.
 * Only the SHA-256 hash of the token is retained server-side.
 */
export function createSession(userId: string): { token: string; expiresAt: number } {
  const token = randomBytes(32).toString("hex");
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;

  sessionStore.set(hashToken(token), {
    userId,
    createdAt: now,
    expiresAt,
    lastSeenAt: now,
  });

  return { token, expiresAt };
}

/**
 * Resolves a bearer/cookie token to its session record. Returns null for an
 * unknown, expired, or malformed token — callers must treat null as
 * "not authenticated", never falling back to a default identity.
 */
export function getSession(token: string | null | undefined): ISessionRecord | null {
  if (!token) return null;

  const record = sessionStore.get(hashToken(token));
  if (!record) return null;

  if (record.expiresAt < Date.now()) {
    sessionStore.delete(hashToken(token));
    return null;
  }

  record.lastSeenAt = Date.now();
  return record;
}

/** Invalidates a single session (logout). */
export function destroySession(token: string | null | undefined): void {
  if (!token) return;
  sessionStore.delete(hashToken(token));
}

/** Invalidates every session belonging to a user (e.g. forced logout, suspension). */
export function destroyAllSessionsForUser(userId: string): void {
  for (const [key, record] of sessionStore.entries()) {
    if (record.userId === userId) {
      sessionStore.delete(key);
    }
  }
}
