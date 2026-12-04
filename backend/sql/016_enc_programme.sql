-- Add the ENC programme family for new Enclaves cohorts. Specific programme
-- names/codes remain in the intake payload; routing uses the shared ENC code.
ALTER TABLE public.group_cases
  DROP CONSTRAINT IF EXISTS group_cases_program_code_check;

ALTER TABLE public.group_cases
  ADD CONSTRAINT group_cases_program_code_check
  CHECK (program_code IS NULL OR program_code IN ('PPP', 'RBP', 'CMP', 'ENC'));
