export type KitchenStage = 'CONFIRMED' | 'PREPARING' | 'READY' | 'DISPATCHED' | 'COMPLETED' | 'ON_HOLD';
export type CancellationDisposition =
  'AUTOMATIC_FULL_REFUND' | 'STAFF_ASSISTED_FULL_REFUND' | 'AUTHORIZED_EXCEPTION_REQUIRED';

const KITCHEN_TRANSITIONS: Readonly<Record<KitchenStage, readonly KitchenStage[]>> = {
  CONFIRMED: ['PREPARING', 'ON_HOLD'],
  PREPARING: ['READY', 'ON_HOLD'],
  READY: ['DISPATCHED', 'ON_HOLD'],
  DISPATCHED: ['COMPLETED', 'ON_HOLD'],
  ON_HOLD: ['CONFIRMED', 'PREPARING', 'READY'],
  COMPLETED: [],
};

export function mayTransitionKitchenStage(from: KitchenStage, to: KitchenStage): boolean {
  return KITCHEN_TRANSITIONS[from].includes(to);
}

export function cancellationDisposition(placedAt: Date, requestedAt: Date): CancellationDisposition {
  const elapsed = requestedAt.getTime() - placedAt.getTime();
  if (!Number.isFinite(elapsed) || elapsed < 0)
    throw new Error('Cancellation request time cannot precede order placement.');
  if (elapsed <= 30 * 60_000) return 'AUTOMATIC_FULL_REFUND';
  if (elapsed <= 24 * 60 * 60_000) return 'STAFF_ASSISTED_FULL_REFUND';
  return 'AUTHORIZED_EXCEPTION_REQUIRED';
}
