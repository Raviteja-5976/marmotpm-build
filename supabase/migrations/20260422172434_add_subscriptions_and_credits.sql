-- 1. Alter public.users table to remove columns if they exist
ALTER TABLE public.users 
  DROP COLUMN IF EXISTS plan,
  DROP COLUMN IF EXISTS credits,
  DROP COLUMN IF EXISTS plan_expires_at;

-- 2. Create subscriptions table
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  plan text NOT NULL DEFAULT 'free',
  provider text,
  provider_subscription_id text,
  status text NOT NULL DEFAULT 'active',
  current_period_start timestamp with time zone,
  current_period_end timestamp with time zone,
  cancel_at_period_end boolean DEFAULT false,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now()
);

-- Enable RLS for subscriptions
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own subscriptions."
  ON public.subscriptions FOR SELECT
  USING ( auth.uid() = user_id );

-- 3. Create user_credits table
CREATE TABLE IF NOT EXISTS public.user_credits (
  user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  subscription_credits integer NOT NULL DEFAULT 50,
  purchased_credits integer NOT NULL DEFAULT 0,
  updated_at timestamp with time zone DEFAULT now()
);

-- Enable RLS for user_credits
ALTER TABLE public.user_credits ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own credits."
  ON public.user_credits FOR SELECT
  USING ( auth.uid() = user_id );

CREATE POLICY "Users can update their own credits."
  ON public.user_credits FOR UPDATE
  USING ( auth.uid() = user_id );

-- 4. Create credit_usage_logs table
CREATE TABLE IF NOT EXISTS public.credit_usage_logs (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  action_type text NOT NULL,
  credits_used integer NOT NULL,
  metadata_json jsonb DEFAULT '{}'::jsonb,
  created_at timestamp with time zone DEFAULT now()
);

-- Enable RLS for credit_usage_logs
ALTER TABLE public.credit_usage_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own credit usage logs."
  ON public.credit_usage_logs FOR SELECT
  USING ( auth.uid() = user_id );

-- 5. Set up triggers for updated_at
CREATE TRIGGER on_subscriptions_updated
  BEFORE UPDATE ON public.subscriptions
  FOR EACH ROW EXECUTE PROCEDURE public.handle_updated_at();

CREATE TRIGGER on_user_credits_updated
  BEFORE UPDATE ON public.user_credits
  FOR EACH ROW EXECUTE PROCEDURE public.handle_updated_at();

-- 6. Update handle_new_user to also populate subscriptions and user_credits
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.users (id, email, name, avatar_url)
  VALUES (
    NEW.id,
    NEW.email,
    NEW.raw_user_meta_data->>'name',
    NEW.raw_user_meta_data->>'avatar_url'
  );

  INSERT INTO public.subscriptions (user_id, plan, status)
  VALUES (NEW.id, 'free', 'active');

  INSERT INTO public.user_credits (user_id, subscription_credits, purchased_credits)
  VALUES (NEW.id, 50, 0);

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
