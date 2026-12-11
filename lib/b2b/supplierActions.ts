import type { RepositorySet, SuborderRecord } from "@/lib/db/repositories/types";

export class SuborderNotFoundError extends Error {
  constructor() {
    super("Suborder not found.");
    this.name = "SuborderNotFoundError";
  }
}
export class ReservationExpiredError extends Error {
  constructor() {
    super("The reservation window for this suborder has expired; it has been auto-rejected.");
    this.name = "ReservationExpiredError";
  }
}
export class InvalidSuborderTransitionError extends Error {
  constructor(from: string, to: string) {
    super(`Cannot transition suborder from ${from} to ${to}.`);
    this.name = "InvalidSuborderTransitionError";
  }
}

async function releaseSuborderStockAndCredit(repos: RepositorySet, orderId: string) {
  const reservations = await repos.reservations.listByOrderId(orderId);
  for (const res of reservations) {
    if (res.status === "ACTIVE") await repos.reservations.release(res.id, "REJECTED");
    else if (res.status === "COMMITTED") await repos.reservations.reverseCommitted(res.id);
  }
  await repos.creditHolds.releaseAllocation(orderId);
}

/**
 * Accept-time guard: a supplier can never accept past its reservation
 * window (the same deadline used for the supplier's acceptance window, per
 * the approved plan). Expired is treated exactly like an explicit reject —
 * same release path, exactly once.
 */
export async function acceptSuborder(repos: RepositorySet, orderId: string, performedById: string): Promise<SuborderRecord> {
  const order = await repos.b2bOrders.findSuborderById(orderId);
  if (!order) throw new SuborderNotFoundError();
  if (order.status === "PROCESSING") return order; // idempotent retry
  if (order.status !== "PENDING_SUPPLIER_ACCEPTANCE") throw new InvalidSuborderTransitionError(order.status, "PROCESSING");

  const reservations = await repos.reservations.listByOrderId(orderId);
  const now = new Date();
  const expired = reservations.some((r) => r.status === "ACTIVE" && r.expiresAt < now);
  if (expired) {
    await releaseSuborderStockAndCredit(repos, orderId);
    await repos.b2bOrders.updateSuborderStatus(orderId, "REJECTED", { rejectionReason: "Reservation window expired before supplier acceptance." });
    throw new ReservationExpiredError();
  }

  for (const res of reservations) {
    if (res.status === "ACTIVE") await repos.reservations.commit(res.id);
  }
  await repos.creditHolds.consumeAllocation(orderId);

  const invoice = await repos.invoices.createForSuborder({
    orderId,
    pharmacyId: order.pharmacyId,
    companyName: order.companyId || order.depotId || "Supplier",
    netPayable: order.netPayableAmount,
  });
  await repos.ledger.createDebit({ pharmacyId: order.pharmacyId, orderId, amount: order.netPayableAmount, previousBalance: 0 });
  void invoice;

  return repos.b2bOrders.updateSuborderStatus(orderId, "PROCESSING");
}

export async function rejectSuborder(repos: RepositorySet, orderId: string, reason: string, performedById: string): Promise<SuborderRecord> {
  const order = await repos.b2bOrders.findSuborderById(orderId);
  if (!order) throw new SuborderNotFoundError();
  if (order.status === "REJECTED" || order.status === "CANCELLED") return order; // idempotent
  if (!["PENDING_SUPPLIER_ACCEPTANCE", "PROCESSING", "ALLOCATED"].includes(order.status)) {
    throw new InvalidSuborderTransitionError(order.status, "REJECTED");
  }

  const wasCommitted = order.status !== "PENDING_SUPPLIER_ACCEPTANCE";
  await releaseSuborderStockAndCredit(repos, orderId);
  if (wasCommitted) {
    // Correction: a post-commit cancellation must post an offsetting ledger
    // entry rather than "releasing" a hold allocation that was already
    // consumed into a real invoice debit — the original INVOICE_DEBIT row
    // is never mutated or deleted.
    await repos.ledger.createAdjustment({ pharmacyId: order.pharmacyId, orderId, amount: order.netPayableAmount, previousBalance: 0, notes: `Reversal for rejected order: ${reason}` });
  }

  return repos.b2bOrders.updateSuborderStatus(orderId, "REJECTED", { rejectionReason: reason });
}

export async function dispatchSuborder(repos: RepositorySet, orderId: string): Promise<SuborderRecord> {
  const order = await repos.b2bOrders.findSuborderById(orderId);
  if (!order) throw new SuborderNotFoundError();
  if (order.status === "DISPATCHED" || order.status === "DELIVERED") return order;
  if (!["PROCESSING", "ALLOCATED", "READY_FOR_DISPATCH"].includes(order.status)) {
    throw new InvalidSuborderTransitionError(order.status, "DISPATCHED");
  }
  return repos.b2bOrders.updateSuborderStatus(orderId, "DISPATCHED");
}

export async function deliverSuborder(repos: RepositorySet, orderId: string): Promise<SuborderRecord> {
  const order = await repos.b2bOrders.findSuborderById(orderId);
  if (!order) throw new SuborderNotFoundError();
  if (order.status === "DELIVERED") return order;
  if (order.status !== "DISPATCHED" && order.status !== "SHIPPED") {
    throw new InvalidSuborderTransitionError(order.status, "DELIVERED");
  }
  return repos.b2bOrders.updateSuborderStatus(orderId, "DELIVERED");
}

/** Pharmacy-initiated cancellation of a parent order: cancels every suborder that is not already shipped/delivered. */
export async function cancelParentOrder(repos: RepositorySet, parentOrderId: string, reason: string): Promise<void> {
  const parent = await repos.b2bOrders.findParentById(parentOrderId);
  if (!parent) throw new Error("Parent order not found");
  for (const suborder of parent.suborders) {
    if (["DISPATCHED", "SHIPPED", "DELIVERED", "CANCELLED", "REJECTED"].includes(suborder.status)) continue;
    const wasCommitted = suborder.status !== "PENDING_SUPPLIER_ACCEPTANCE";
    await releaseSuborderStockAndCredit(repos, suborder.id);
    if (wasCommitted) {
      await repos.ledger.createAdjustment({ pharmacyId: suborder.pharmacyId, orderId: suborder.id, amount: suborder.netPayableAmount, previousBalance: 0, notes: `Reversal for cancelled parent order: ${reason}` });
    }
    await repos.b2bOrders.updateSuborderStatus(suborder.id, "CANCELLED", { rejectionReason: reason });
  }
}
