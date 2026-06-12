import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import ProjectMilestonesClient from "./ProjectMilestonesClient";

export const metadata = {
  title: "Project Milestones | MarmotPM",
  description: "View and manage your project milestones.",
};

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function ProjectDetailPage({ params }: PageProps) {
  // Await params as required by Next.js 15 App Router
  const { id: projectId } = await params;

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

  // 3. Fetch milestones (tasks of type 'milestone')
  const { data: milestonesData } = await supabaseAdmin
    .from("tasks")
    .select("*")
    .eq("project_id", projectId)
    .eq("type", "milestone")
    .order("created_at", { ascending: true });

  const milestones = milestonesData || [];

  // 4. Fetch all tasks under this project (type = 'task') to compute milestone progress percentages
  const { data: tasksData } = await supabaseAdmin
    .from("tasks")
    .select("*")
    .eq("project_id", projectId)
    .eq("type", "task");

  const tasks = tasksData || [];

  // 5. Fetch dependencies for milestones in this project
  const milestoneIds = milestones.map((m) => m.id);
  interface Dependency {
    task_id: string;
    depends_on_task_id: string;
  }
  let dependencies: Dependency[] = [];
  
  if (milestoneIds.length > 0) {
    const { data: depData } = await supabaseAdmin
      .from("task_dependencies")
      .select("task_id, depends_on_task_id")
      .in("task_id", milestoneIds);
    dependencies = (depData as Dependency[]) || [];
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

  // 7. Fetch current project phase
  const { data: phaseRecord } = await supabaseAdmin
    .from("phase")
    .select("phase")
    .eq("projectid", projectId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const currentPhase = phaseRecord?.phase || "design";

  return (
    <ProjectMilestonesClient
      project={project}
      initialMilestones={milestones}
      tasks={tasks}
      dependencies={dependencies}
      activities={activities}
      displayName={displayName}
      isFreeTier={isFreeTier}
      currentPhase={currentPhase}
    />
  );
}
