/**
 * Per-entity async mutex for the memory repository adapter only.
 *
 * Same globalThis-backed singleton pattern as lib/auth/sessionStore.ts /
 * otpStore.ts, applied here to serialize concurrent counter mutations
 * (CompanyWarehouseStock / Batch available/reserved/damaged/pending units)
 * within a single Node process. This has no effect across multiple
 * processes/instances — it is a dev/test-only concurrency guard, matching
 * the memory adapter's own dev/test-only status.
 *
 * The Prisma adapter never uses this file — it achieves atomicity via
 * prisma.$transaction + conditional updateMany/count checks instead (see
 * lib/db/adapters/prisma/companyWarehouse.ts and depotInventory.ts).
 */

type QueueEntry = { resolve: () => void };

interface LockState {
  queues: Map<string, QueueEntry[]>;
  locked: Set<string>;
}

const globalForLock = globalThis as unknown as { medgoInventoryLock?: LockState };

function getState(): LockState {
  if (!globalForLock.medgoInventoryLock) {
    globalForLock.medgoInventoryLock = { queues: new Map(), locked: new Set() };
  }
  return globalForLock.medgoInventoryLock;
}

async function acquireOne(key: string): Promise<() => void> {
  const state = getState();
  if (!state.locked.has(key)) {
    state.locked.add(key);
    return () => release(key);
  }
  return new Promise<() => void>((resolve) => {
    const queue = state.queues.get(key) || [];
    queue.push({
      resolve: () => resolve(() => release(key)),
    });
    state.queues.set(key, queue);
  });
}

function release(key: string): void {
  const state = getState();
  const queue = state.queues.get(key);
  if (queue && queue.length > 0) {
    const next = queue.shift()!;
    state.queues.set(key, queue);
    next.resolve();
  } else {
    state.locked.delete(key);
  }
}

/**
 * Runs `fn` while holding the lock for every key in `keys`, acquired in a
 * fixed lexicographic order (deduplicated) regardless of the order they're
 * passed in — this prevents a deadlock between two concurrent callers that
 * would otherwise lock the same two entities in opposite orders (e.g. a
 * transfer touching both a CompanyWarehouseStock row and a new Batch row).
 */
export async function withInventoryLock<T>(keys: string[], fn: () => Promise<T>): Promise<T> {
  const sortedUnique = Array.from(new Set(keys)).sort();
  const releases: Array<() => void> = [];
  try {
    for (const key of sortedUnique) {
      releases.push(await acquireOne(key));
    }
    return await fn();
  } finally {
    for (const rel of releases.reverse()) rel();
  }
}
