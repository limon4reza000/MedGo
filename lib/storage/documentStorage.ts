/**
 * Local-filesystem business document storage, behind a narrow interface so
 * a future S3 (or other object-store) implementation can replace it without
 * changing any route handler. Files are written outside `public/` — never
 * directly web-accessible — and are only ever served back through the
 * authenticated streaming route (app/api/business-documents/[id]/file).
 */

import { randomBytes } from "crypto";
import { promises as fs } from "fs";
import path from "path";

const STORAGE_ROOT = path.join(process.cwd(), "storage", "business-documents");

export const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const MAGIC_BYTES: Array<{ mime: string; ext: string; check: (buf: Buffer) => boolean }> = [
  { mime: "application/pdf", ext: "pdf", check: (b) => b.slice(0, 4).toString("ascii") === "%PDF" },
  { mime: "image/jpeg", ext: "jpg", check: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  {
    mime: "image/png",
    ext: "png",
    check: (b) => b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  },
  { mime: "image/webp", ext: "webp", check: (b) => b.slice(0, 4).toString("ascii") === "RIFF" && b.slice(8, 12).toString("ascii") === "WEBP" },
];

export class UnsupportedFileTypeError extends Error {
  constructor() {
    super("Unsupported file type. Only PDF, JPG, PNG, and WebP are accepted.");
    this.name = "UnsupportedFileTypeError";
  }
}

export class FileTooLargeError extends Error {
  constructor() {
    super(`File exceeds the ${MAX_FILE_SIZE_BYTES / (1024 * 1024)}MB limit.`);
    this.name = "FileTooLargeError";
  }
}

/** Sniffs real file bytes rather than trusting the client-supplied Content-Type. */
export function detectRealMimeType(buffer: Buffer): { mime: string; ext: string } | null {
  for (const candidate of MAGIC_BYTES) {
    if (candidate.check(buffer)) return { mime: candidate.mime, ext: candidate.ext };
  }
  return null;
}

async function ensureStorageRoot(): Promise<void> {
  await fs.mkdir(STORAGE_ROOT, { recursive: true });
}

/**
 * Validates and persists an uploaded document's bytes. Returns an opaque
 * storageKey — never a public URL — to be stored in BusinessDocument.
 */
export async function storeDocumentFile(buffer: Buffer): Promise<{ storageKey: string; mimeType: string }> {
  if (buffer.byteLength > MAX_FILE_SIZE_BYTES) {
    throw new FileTooLargeError();
  }
  const detected = detectRealMimeType(buffer);
  if (!detected) {
    throw new UnsupportedFileTypeError();
  }

  await ensureStorageRoot();
  const storageKey = `${randomBytes(16).toString("hex")}.${detected.ext}`;
  await fs.writeFile(path.join(STORAGE_ROOT, storageKey), buffer);
  return { storageKey, mimeType: detected.mime };
}

export async function readDocumentFile(storageKey: string): Promise<Buffer> {
  const safeName = path.basename(storageKey); // defeats path traversal
  return fs.readFile(path.join(STORAGE_ROOT, safeName));
}

export async function deleteDocumentFile(storageKey: string): Promise<void> {
  const safeName = path.basename(storageKey);
  await fs.rm(path.join(STORAGE_ROOT, safeName), { force: true });
}
