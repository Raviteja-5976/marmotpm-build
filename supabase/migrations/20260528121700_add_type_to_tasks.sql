-- Add type column to tasks table with check constraint and default value
ALTER TABLE public.tasks 
ADD COLUMN IF NOT EXISTS type TEXT CHECK (type IN ('milestone', 'task', 'subtask')) DEFAULT 'task';
