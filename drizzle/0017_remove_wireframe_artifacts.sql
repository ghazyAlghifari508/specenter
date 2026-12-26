-- S02 — Retire the Wireframe artifact from the active product.
--
-- The product now goes Features Map → Spec. This forward migration only touches
-- data that belongs to the removed feature; every other artifact, billing record
-- and ownership relationship is preserved.
--
-- Order matters:
--   1. Finalize any non-terminal Wireframe operation so nothing is left queued or
--      running for an operation type the runtime no longer recognizes.
--   2. Drop the now-unused project columns.
--
-- Historical accounting is kept: the operation rows (type, status, attempt
-- counters, timings) remain in `execution_operations` as immutable evidence.

-- 1. Resolve obsolete Wireframe operations through a safe terminal transition.
--    Queued/running/cancellation-requested rows become `failed` with the safe
--    `unavailable` code, and the execution-ownership coherence constraint holds
--    because a terminal row has no lease.
UPDATE "execution_operations"
SET
  "status" = 'failed',
  "error_code" = 'unavailable',
  "error_message" = 'Wireframe was removed from the product; this operation is obsolete.',
  "completed_at" = now(),
  "execution_owner" = NULL,
  "lease_expires_at" = NULL,
  "last_heartbeat_at" = NULL
WHERE "operation_type" = 'wireframe.generate-structure'
  AND "status" IN ('queued', 'running', 'cancellation_requested');--> statement-breakpoint

-- 2. Remove the retired artifact storage. A project that was waiting on a
--    Wireframe is already a Features-stage project with an accepted Features Map,
--    so it lands on the canonical Features Map → Spec path with no data loss.
--    Projects already in Spec/AC/Design/Build keep their downstream artifacts.
ALTER TABLE "projects" DROP COLUMN "wireframe_state";--> statement-breakpoint
ALTER TABLE "projects" DROP COLUMN "wireframe_decision";
