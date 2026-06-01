import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import MilestoneTasksClient from "./MilestoneTasksClient";

export const metadata = {
  title: "Milestone Tasks | MarmotPM",
  description: "View and manage tasks for your project milestone.",
};

interface PageProps {
  params: Promise<{ id: string; milestoneId: string }>;
}

interface Task {
  id: string;
  project_id: string;
  parent_task_id: string | null;
  title: string;
  description: string | null;
  assigned_to: string | null;
  status: "todo" | "in_progress" | "done" | "blocked";
  priority: "low" | "medium" | "high";
  deadline: string | null;
  estimated_hours: number | null;
  position: number | null;
  type: "milestone" | "task" | "subtask";
  created_at: string | null;
}

interface DbMember {
  user_id: string;
  role: string;
  users: {
    id: string;
    name: string | null;
    email: string;
  } | null;
}

export default async function MilestoneDetailPage({ params }: PageProps) {
  // Await params as required by Next.js 15 App Router
  const { id: projectId, milestoneId } = await params;

  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();

  if (!user || error) {
    redirect("/login");
  }

  // Create admin client using the service role key to bypass the infinite recursion RLS policies
  const supabaseAdmin = createSupabaseClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  // 1. Fetch project details
  const { data: project, error: projectError } = await supabaseAdmin
    .from("projects")
    .select("*")
    .eq("id", projectId)
    .maybeSingle();

  if (projectError || !project) {
    console.error("Project not found or error:", projectError);
    redirect("/projects");
  }

  // 2. Fetch subscription for the sidebar
  const { data: subscription } = await supabase
    .from("subscriptions")
    .select("plan")
    .eq("user_id", user.id)
    .single();

  const isFreeTier = !subscription || subscription.plan === "free";
  const displayName = user.user_metadata?.name || user.email || "User";

  // 3. Fetch specific milestone (task with type = 'milestone')
  const { data: milestone, error: milestoneError } = await supabaseAdmin
    .from("tasks")
    .select("*")
    .eq("id", milestoneId)
    .eq("type", "milestone")
    .maybeSingle();

  if (milestoneError || !milestone) {
    console.error("Milestone not found or error:", milestoneError);
    redirect(`/projects/${projectId}`);
  }

  // 4. Fetch all tasks under this milestone (type = 'task', parent_task_id = milestoneId)
  const { data: tasksData } = await supabaseAdmin
    .from("tasks")
    .select("*")
    .eq("project_id", projectId)
    .eq("parent_task_id", milestoneId)
    .eq("type", "task")
    .order("created_at", { ascending: true });

  const tasks: Task[] = (tasksData as Task[]) || [];

  // 5. Fetch all subtasks for these tasks (type = 'subtask', parent_task_id in tasks)
  let subtasks: Task[] = [];
  if (tasks.length > 0) {
    const taskIds = tasks.map(t => t.id);
    const { data: subtasksData } = await supabaseAdmin
      .from("tasks")
      .select("*")
      .eq("project_id", projectId)
      .eq("type", "subtask")
      .in("parent_task_id", taskIds)
      .order("created_at", { ascending: true });
    
    subtasks = (subtasksData as Task[]) || [];
  }

  // 6. Fetch project history / activity logs (max 30 items)
  const { data: historyData } = await supabaseAdmin
    .from("project_history")
    .select(`
      id,
      change_summary,
      created_at,
      changed_by
    `)
    .eq("project_id", projectId)
    .order("created_at", { ascending: false })
    .limit(30);

  const activities = historyData || [];

  // 7. Fetch all project members to assign tasks/subtasks to
  const { data: membersData } = await supabaseAdmin
    .from("project_members")
    .select(`
      user_id,
      role,
      users (
        id,
        name,
        email
      )
    `)
    .eq("project_id", projectId);

  const members = ((membersData || []) as unknown as DbMember[]).map((m) => ({
    id: m.users?.id || m.user_id,
    name: m.users?.name || m.users?.email?.split("@")[0] || "Member",
    email: m.users?.email || ""
  }));

  return (
    <MilestoneTasksClient
      project={project}
      milestone={milestone}
      initialTasks={tasks}
      initialSubtasks={subtasks}
      activities={activities}
      displayName={displayName}
      isFreeTier={isFreeTier}
      members={members}
    />
  );
}
