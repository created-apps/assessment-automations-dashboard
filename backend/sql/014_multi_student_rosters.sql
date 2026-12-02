-- One project flow / WhatsApp group can contain an arbitrary student roster.
-- group_cases keeps its legacy primary-student columns during the rollout;
-- case_students is authoritative for the complete roster.
CREATE TABLE IF NOT EXISTS public.case_students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id uuid NOT NULL REFERENCES public.group_cases(id) ON DELETE CASCADE,
  intake_row_id text,
  student_name text NOT NULL,
  student_phone text,
  student_email text,
  parent_name text,
  parent_phone text,
  parent_email text,
  is_primary boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'ACTIVE'
    CHECK (status IN ('ACTIVE', 'REMOVED')),
  added_by text,
  added_at timestamptz NOT NULL DEFAULT now(),
  removed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (case_id, intake_row_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS case_students_one_active_flow_per_intake
  ON public.case_students (intake_row_id)
  WHERE intake_row_id IS NOT NULL AND status = 'ACTIVE';
CREATE UNIQUE INDEX IF NOT EXISTS case_students_one_primary_per_case
  ON public.case_students (case_id)
  WHERE is_primary AND status = 'ACTIVE';
CREATE INDEX IF NOT EXISTS case_students_case_active
  ON public.case_students (case_id, status);

-- Every legacy case begins as a one-student roster. intake_row_id is left null
-- because old group_cases only retain sheet_row, not the stable intake UUID.
INSERT INTO public.case_students (
  case_id, student_name, student_phone, student_email,
  parent_name, parent_phone, parent_email, is_primary, added_by
)
SELECT
  c.id, c.student_name, c.student_phone, c.student_email,
  c.parent_name, c.parent_phone, c.parent_email, true, 'migration'
FROM public.group_cases c
WHERE NOT EXISTS (
  SELECT 1 FROM public.case_students cs
  WHERE cs.case_id = c.id AND cs.status = 'ACTIVE'
);

ALTER TABLE public.case_students ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.case_students FROM anon, authenticated;
