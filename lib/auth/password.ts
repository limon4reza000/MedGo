import { randomBytes, scryptSync, timingSafeEqual } from "crypto";

const KEY_LENGTH = 64;

/**
 * Hashes a plaintext password with a random per-password salt using scrypt
 * (Node's built-in KDF — avoids adding a native bcrypt dependency).
 * Format: scrypt:<saltHex>:<hashHex>
 */
export function hashPassword(plainText: string): string {
  const salt = randomBytes(16);
  const derived = scryptSync(plainText, salt, KEY_LENGTH);
  return `scrypt:${salt.toString("hex")}:${derived.toString("hex")}`;
}

/**
 * Verifies a plaintext password against a stored scrypt hash using a
 * timing-safe comparison. Never throws on malformed input.
 */
export function verifyPassword(plainText: string, storedHash: string): boolean {
  try {
    const [scheme, saltHex, hashHex] = storedHash.split(":");
    if (scheme !== "scrypt" || !saltHex || !hashHex) {
      return false;
    }
    const salt = Buffer.from(saltHex, "hex");
    const expected = Buffer.from(hashHex, "hex");
    const actual = scryptSync(plainText, salt, expected.length);
    if (actual.length !== expected.length) {
      return false;
    }
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}
