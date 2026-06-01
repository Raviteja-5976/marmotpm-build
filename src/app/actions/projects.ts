"use server";

import { createClient } from "@/utils/supabase/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { buildProjectSnapshot } from "@/lib/snapshot-helper";
import fs from "fs";
import path from "path";

function mapProjectType(type: string | null | undefined): string {
  if (!type) return "other";
  const t = type.toLowerCase().trim();
  if (t === "webapp") return "WebApp";
  if (t === "aiml project" || t === "aiml") return "AIML";
  if (t === "website") return "Website";
  if (t === "automation") return "Automation";
  if (t === "system software") return "System Software";
  if (t === "mobile application" || t === "application") return "Application";
  return "other";
}

function mapProjectPurpose(purpose: string | null | undefined): string {
  if (!purpose) return "Other";
  const p = purpose.toLowerCase().trim();
  if (p === "personal project" || p === "personal") return "Personal";
  if (p === "hackthon project" || p === "hackathon project" || p === "hackathon") return "Hackathon";
  if (p === "client project") return "Client Project";
  if (p === "internal project") return "Internal Project";
  if (p === "freelancing project") return "Freelancing Project";
  if (p === "research") return "Research";
  if (p === "opensource") return "OpenSource";
  return "Other";
}

export async function createProject(formData: FormData) {
  const name = formData.get("name") as string;
  const description = formData.get("description") as string;
  const github_repo_url = formData.get("github_repo_url") as string;
  const type = formData.get("type") as string;
  const purpose = formData.get("purpose") as string;
  const is_public = formData.get("is_public") === "on";

  if (!name) {
    return { error: "Project name is required" };
  }

  // Authenticate using the regular user client
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "You must be logged in to create a project" };
  }

  // Create admin client using the service role key to bypass the infinite recursion RLS policies
  const supabaseAdmin = createSupabaseClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  // Check if user exists in public.users table. If not, insert them to prevent foreign key violation!
  const { data: publicUser, error: publicUserError } = await supabaseAdmin
    .from("users")
    .select("id")
    .eq("id", user.id)
    .maybeSingle();

  if (publicUserError) {
    console.error("Failed to check public user existence", publicUserError);
  }

  if (!publicUser) {
    const { error: createUserError } = await supabaseAdmin
      .from("users")
      .insert({
        id: user.id,
        email: user.email || "",
        name: user.user_metadata?.name || user.user_metadata?.full_name || user.email?.split('@')[0] || "User",
        avatar_url: user.user_metadata?.avatar_url || null,
        skills: []
      });

    if (createUserError) {
      console.error("Failed to create public user record", createUserError);
      return { error: "Failed to create user profile in database" };
    }
  }

  // Insert project using the admin client
  const { data: project, error: insertError } = await supabaseAdmin
    .from("projects")
    .insert({
      name,
      description,
      github_repo_url,
      type,
      purpose,
      is_public,
      created_by: user.id,
      status: 'active'
    })
    .select()
    .single();

  if (insertError) {
    console.error("Failed to create project", insertError);
    return { error: "Failed to create project" };
  }

  // Create initial project phase (default: 'design') in phase table
  const { error: phaseError } = await supabaseAdmin
    .from("phase")
    .insert({
      projectid: project.id,
      phase: 'design'
    });

  if (phaseError) {
    console.error("Failed to create initial project phase", phaseError);
  }

  // Create JSON snapshot and history record according to requested schema
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let projectJson: any = {};
  try {
    projectJson = await buildProjectSnapshot(project.id);
  } catch (err) {
    console.error("Failed to build project snapshot, using safe blueprint fallback", err);
    // Robust Fallback: Load the full blueprint structure so we don't lose team, architecture, etc.
    try {
      const blueprintPath = path.join(process.cwd(), "project-blueprint.json");
      const blueprint = JSON.parse(fs.readFileSync(blueprintPath, "utf8"));
      blueprint.project = {
        id: project.id,
        name: project.name || "",
        description: project.description || "",
        type: mapProjectType(project.type),
        for: mapProjectPurpose(project.purpose),
        status: "Planning",
        tags: []
      };
      projectJson = blueprint;
    } catch (fallbackErr) {
      console.error("Critical: Blueprint blueprint read failed", fallbackErr);
      projectJson = {
        project: {
          id: project.id,
          name: project.name || "",
          description: project.description || "",
          type: mapProjectType(project.type),
          for: mapProjectPurpose(project.purpose),
          status: "Planning"
        }
      };
    }
  }

  // Insert into project_snapshots table
  const { error: snapshotError } = await supabaseAdmin
    .from("project_snapshots")
    .insert({
      project_id: project.id,
      snapshot_json: projectJson,
      version: 1
    });

  if (snapshotError) {
    console.error("Failed to create project snapshot", snapshotError);
  }

  // Insert into project_history table (only stores project-manager block in snapshots)
  const { error: historyError } = await supabaseAdmin
    .from("project_history")
    .insert({
      project_id: project.id,
      previous_state_json: null,
      new_state_json: projectJson?.["project-manager"] || {},
      change_summary: "Project created",
      changed_by: user.id
    });

  if (historyError) {
    console.error("Failed to create project history", historyError);
  }

  // Also add user as owner to project_members
  const { error: memberError } = await supabaseAdmin
    .from("project_members")
    .insert({
      project_id: project.id,
      user_id: user.id,
      role: 'owner'
    });

  if (memberError) {
    console.error("Failed to add project member", memberError);
    // Continue anyway as the project was created
  }

  revalidatePath("/projects");
  return { success: true, project };
}
