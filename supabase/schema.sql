-- ==========================================================
-- MarmotPM Database Create Table Schema & RLS Policies Only
-- ==========================================================

-- ==========================================
-- 1. TABLE DEFINITIONS & RLS ENABLEMENT
-- ==========================================

-- Create public.users table
CREATE TABLE IF NOT EXISTS public.users (
  id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  name TEXT,
  avatar_url TEXT,
  skills TEXT[],
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  PRIMARY KEY (id)
);

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

-- Create public.subscriptions table
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  plan TEXT NOT NULL DEFAULT 'free',
  provider TEXT,
  provider_subscription_id TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  current_period_start TIMESTAMP WITH TIME ZONE,
  current_period_end TIMESTAMP WITH TIME ZONE,
  cancel_at_period_end BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

-- Create public.user_credits table
CREATE TABLE IF NOT EXISTS public.user_credits (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  subscription_credits INTEGER NOT NULL DEFAULT 50,
  purchased_credits INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.user_credits ENABLE ROW LEVEL SECURITY;

-- Create public.credit_usage_logs table
CREATE TABLE IF NOT EXISTS public.credit_usage_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL,
  credits_used INTEGER NOT NULL,
  metadata_json JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.credit_usage_logs ENABLE ROW LEVEL SECURITY;

-- Create public.payments table
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  subscription_id UUID REFERENCES public.subscriptions(id) ON DELETE SET NULL,
  amount NUMERIC NOT NULL,
  currency TEXT NOT NULL,
  payment_type TEXT NOT NULL,
  provider TEXT,
  provider_payment_id TEXT,
  status TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

-- Create public.projects table
CREATE TABLE IF NOT EXISTS public.projects (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    status TEXT CHECK (status IN ('active', 'archived')) DEFAULT 'active',
    type TEXT,
    purpose TEXT,
    is_public BOOLEAN DEFAULT false,
    github_repo_url TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

-- Create public.project_members table
CREATE TABLE IF NOT EXISTS public.project_members (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE NOT NULL,
    user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
    role TEXT CHECK (role IN ('owner', 'admin', 'member')) DEFAULT 'member',
    joined_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(project_id, user_id)
);

ALTER TABLE public.project_members ENABLE ROW LEVEL SECURITY;

-- Create public.tasks table
CREATE TABLE IF NOT EXISTS public.tasks (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE NOT NULL,
    parent_task_id UUID REFERENCES public.tasks(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    description JSONB DEFAULT '{"taskid": []}'::jsonb,
    assigned_to UUID REFERENCES public.users(id) ON DELETE SET NULL,
    status TEXT CHECK (status IN ('todo', 'in_progress', 'done', 'blocked')) DEFAULT 'todo',
    priority TEXT CHECK (priority IN ('low', 'medium', 'high')) DEFAULT 'medium',
    type TEXT CHECK (type IN ('milestone', 'task', 'subtask')) DEFAULT 'task',
    deadline TIMESTAMP WITH TIME ZONE,
    estimated_hours NUMERIC,
    position NUMERIC,
    phase TEXT CHECK (phase IN ('design', 'build')),
    version NUMERIC DEFAULT 1.0,
    media JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;

-- Create public.phase table
CREATE TABLE IF NOT EXISTS public.phase (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    projectid UUID REFERENCES public.projects(id) ON DELETE CASCADE NOT NULL,
    phase TEXT CHECK (phase IN ('design', 'build')) NOT NULL DEFAULT 'design',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.phase ENABLE ROW LEVEL SECURITY;

-- Create public.task_dependencies table
CREATE TABLE IF NOT EXISTS public.task_dependencies (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    task_id UUID REFERENCES public.tasks(id) ON DELETE CASCADE NOT NULL,
    depends_on_task_id UUID REFERENCES public.tasks(id) ON DELETE CASCADE NOT NULL,
    UNIQUE(task_id, depends_on_task_id)
);

ALTER TABLE public.task_dependencies ENABLE ROW LEVEL SECURITY;

-- Create public.project_history table
CREATE TABLE IF NOT EXISTS public.project_history (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE NOT NULL,
    previous_state_json JSONB,
    new_state_json JSONB,
    change_summary TEXT,
    changed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.project_history ENABLE ROW LEVEL SECURITY;

-- Create public.project_snapshots table
CREATE TABLE IF NOT EXISTS public.project_snapshots (
    project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE PRIMARY KEY,
    snapshot_json JSONB,
    version INTEGER DEFAULT 1,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.project_snapshots ENABLE ROW LEVEL SECURITY;

-- ==========================================
-- 2. ROW LEVEL SECURITY (RLS) POLICIES
-- ==========================================

-- Users Policies
CREATE POLICY "Users can view their own profile."
  ON public.users FOR SELECT
  USING ( auth.uid() = id );

CREATE POLICY "Users can update their own profile."
  ON public.users FOR UPDATE
  USING ( auth.uid() = id );

-- Subscriptions Policies
CREATE POLICY "Users can view their own subscriptions."
  ON public.subscriptions FOR SELECT
  USING ( auth.uid() = user_id );

-- User Credits Policies
CREATE POLICY "Users can view their own credits."
  ON public.user_credits FOR SELECT
  USING ( auth.uid() = user_id );

CREATE POLICY "Users can update their own credits."
  ON public.user_credits FOR UPDATE
  USING ( auth.uid() = user_id );

-- Credit Usage Logs Policies
CREATE POLICY "Users can view their own credit usage logs."
  ON public.credit_usage_logs FOR SELECT
  USING ( auth.uid() = user_id );

-- Payments Policies
CREATE POLICY "Users can view their own payments."
  ON public.payments FOR SELECT
  USING ( auth.uid() = user_id );

-- Projects Policies
CREATE POLICY "Users can view public projects, their own projects, or projects they are a member of"
  ON public.projects FOR SELECT
  USING (
    is_public = true OR 
    created_by = auth.uid() OR 
    id IN (SELECT project_id FROM public.project_members WHERE user_id = auth.uid())
  );

CREATE POLICY "Users can create projects"
  ON public.projects FOR INSERT
  WITH CHECK ( auth.uid() = created_by );

CREATE POLICY "Project creators can update their projects"
  ON public.projects FOR UPDATE
  USING ( auth.uid() = created_by );

CREATE POLICY "Project creators can delete their projects"
  ON public.projects FOR DELETE
  USING ( auth.uid() = created_by );

-- Project Members Policies
CREATE POLICY "Users can view project members of their projects"
  ON public.project_members FOR SELECT
  USING (
    user_id = auth.uid() OR 
    EXISTS (
      SELECT 1 
      FROM public.project_members pm
      WHERE pm.project_id = project_members.project_id 
        AND pm.user_id = auth.uid()
    )
  );

CREATE POLICY "Project creators/members can insert members"
  ON public.project_members FOR INSERT
  WITH CHECK (
    (user_id = auth.uid() AND role = 'owner') OR
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_id AND p.created_by = auth.uid()
    )
  );

CREATE POLICY "Project creators can update members"
  ON public.project_members FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_id AND p.created_by = auth.uid()
    )
  );

CREATE POLICY "Project creators can delete members"
  ON public.project_members FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_id AND p.created_by = auth.uid()
    )
  );

-- Tasks Policies
CREATE POLICY "Users can view tasks of projects they can access"
  ON public.tasks FOR SELECT
  USING (
    project_id IN (
      SELECT id FROM public.projects 
      WHERE is_public = true OR created_by = auth.uid()
    ) OR 
    project_id IN (
      SELECT project_id FROM public.project_members 
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Project members and creators can manage tasks"
  ON public.tasks FOR ALL
  USING (
    project_id IN (
      SELECT id FROM public.projects WHERE created_by = auth.uid()
    ) OR
    project_id IN (
      SELECT project_id FROM public.project_members WHERE user_id = auth.uid()
    )
  );

-- Task Dependencies Policies
CREATE POLICY "Users can view task dependencies if they can view the task"
  ON public.task_dependencies FOR SELECT
  USING (
    task_id IN (
      SELECT id FROM public.tasks
    )
  );

CREATE POLICY "Users can manage dependencies if they can manage the task"
  ON public.task_dependencies FOR ALL
  USING (
    task_id IN (
      SELECT id FROM public.tasks
    )
  );

-- Project History Policies
CREATE POLICY "Users can view project history if they can access the project"
  ON public.project_history FOR SELECT
  USING (
    project_id IN (
      SELECT id FROM public.projects 
      WHERE is_public = true OR created_by = auth.uid()
    ) OR 
    project_id IN (
      SELECT project_id FROM public.project_members 
      WHERE user_id = auth.uid()
    )
  );

-- Project Snapshots Policies
CREATE POLICY "Users can view snapshots if they can access the project"
  ON public.project_snapshots FOR SELECT
  USING (
    project_id IN (
      SELECT id FROM public.projects 
      WHERE is_public = true OR created_by = auth.uid()
    ) OR 
    project_id IN (
      SELECT project_id FROM public.project_members 
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Project creators can manage snapshots"
  ON public.project_snapshots FOR ALL
  USING (
    project_id IN (
      SELECT id FROM public.projects WHERE created_by = auth.uid()
    )
  );

-- Phase Policies
CREATE POLICY "Users can view phase if they can access the project"
  ON public.phase FOR SELECT
  USING (
    projectid IN (
      SELECT id FROM public.projects 
      WHERE is_public = true OR created_by = auth.uid()
    ) OR 
    projectid IN (
      SELECT project_id FROM public.project_members 
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Project members and creators can manage phase"
  ON public.phase FOR ALL
  USING (
    projectid IN (
      SELECT id FROM public.projects WHERE created_by = auth.uid()
    ) OR
    projectid IN (
      SELECT project_id FROM public.project_members WHERE user_id = auth.uid()
    )
  );
