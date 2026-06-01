-- ==========================================================
-- MarmotPM Database Drop All Tables & Associated Policies
-- ==========================================================

-- Dropping tables with CASCADE automatically removes all associated RLS policies, 
-- constraints, triggers, and indexes bound to them.

DROP TABLE IF EXISTS public.project_snapshots CASCADE;
DROP TABLE IF EXISTS public.phase CASCADE;
DROP TABLE IF EXISTS public.project_history CASCADE;
DROP TABLE IF EXISTS public.task_dependencies CASCADE;
DROP TABLE IF EXISTS public.tasks CASCADE;
DROP TABLE IF EXISTS public.project_members CASCADE;
DROP TABLE IF EXISTS public.projects CASCADE;
DROP TABLE IF EXISTS public.payments CASCADE;
DROP TABLE IF EXISTS public.credit_usage_logs CASCADE;
DROP TABLE IF EXISTS public.user_credits CASCADE;
DROP TABLE IF EXISTS public.subscriptions CASCADE;
DROP TABLE IF EXISTS public.users CASCADE;
