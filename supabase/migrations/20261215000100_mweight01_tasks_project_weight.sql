-- M-WEIGHT-01: share of the project on a top-level task.
-- HUMAN GATE. Do not apply on dev or production until that gate is written.
-- The app strips this column and retries when the database does not have it.

ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS project_weight integer;

ALTER TABLE public.tasks
  DROP CONSTRAINT IF EXISTS tasks_project_weight_range;

ALTER TABLE public.tasks
  ADD CONSTRAINT tasks_project_weight_range
  CHECK (project_weight IS NULL OR (project_weight >= 1 AND project_weight <= 100));
