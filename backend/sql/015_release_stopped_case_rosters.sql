-- Stopped cases are not active project flows. Preserve their roster rows as
-- history while releasing the intake ids guarded by
-- case_students_one_active_flow_per_intake.
UPDATE public.case_students AS cs
SET
  status = 'REMOVED',
  is_primary = false,
  removed_at = COALESCE(cs.removed_at, gc.operations_stopped_at, now()),
  updated_at = now()
FROM public.group_cases AS gc
WHERE cs.case_id = gc.id
  AND cs.status = 'ACTIVE'
  AND gc.operations_stopped_at IS NOT NULL;
