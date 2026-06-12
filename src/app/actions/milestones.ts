/* eslint-disable @typescript-eslint/no-explicit-any, prefer-const */
"use server";

import { createClient } from "@/utils/supabase/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { buildProjectSnapshot } from "@/lib/snapshot-helper";
import { createDescriptionJson } from "@/lib/description-helper";

// Service client to bypass RLS recursion policies and ensure robust table mutations
const getAdminClient = () => {
  return createSupabaseClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
};

export async function createMilestoneAction(formData: FormData) {
  const projectId = formData.get("projectId") as string;
  const title = formData.get("title") as string;
  const description = formData.get("description") as string || "";
  const priority = (formData.get("priority") || "medium") as "low" | "medium" | "high";
  const status = (formData.get("status") || "todo") as "todo" | "in_progress" | "done" | "blocked";
  const deadlineStr = formData.get("deadline") as string | null;
  const dependsOnTaskId = formData.get("dependsOnTaskId") as string | null;

  if (!projectId || !title) {
    return { error: "Project ID and Title are required" };
  }

  // Authenticate user
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    return { error: "You must be logged in to manage milestones" };
  }

  const supabaseAdmin = getAdminClient();

  // Capture before state blueprint snapshot
  let previousStateJson: any = null;
  try {
    previousStateJson = await buildProjectSnapshot(projectId);
  } catch (err) {
    console.error("Failed to build before state snapshot", err);
  }

  // Validate deadline
  const deadline = deadlineStr && deadlineStr.trim() !== "" ? new Date(deadlineStr).toISOString() : null;

  // Rule check: Check phase table to assign it to design or build (default: design)
  const { data: phaseRecord } = await supabaseAdmin
    .from("phase")
    .select("phase")
    .eq("projectid", projectId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const formPhase = formData.get("phase") as string;
  const calculatedPhase = formPhase === "design" || formPhase === "build" ? formPhase : (phaseRecord?.phase || "design");

  // Insert milestone as a task of type 'milestone'
  let { data: milestone, error: insertError } = await supabaseAdmin
    .from("tasks")
    .insert({
      project_id: projectId,
      title,
      description: createDescriptionJson(description),
      priority,
      status,
      deadline,
      type: "milestone",
      phase: calculatedPhase,
      position: Date.now() / 1000,
      media: {}
    })
    .select()
    .single();

  if (insertError || !milestone) {
    console.error("Failed to create milestone", insertError);
    return { error: `Failed to create milestone in database: ${insertError?.message || "Unknown error"}` };
  }

  // Process and upload media files to Supabase Storage bucket 'media'
  const mediaFiles = formData.getAll("mediaFiles");
  const uploadedUrls: string[] = [];

  for (const item of mediaFiles) {
    if (item instanceof File && item.name && item.size > 0) {
      const file = item as File;
      const buffer = Buffer.from(await file.arrayBuffer());
      const fileNameClean = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
      const filePath = `${projectId}/${milestone.id}/${Date.now()}-${fileNameClean}`;

      const { error: uploadError } = await supabaseAdmin.storage
        .from("media")
        .upload(filePath, buffer, {
          contentType: file.type,
          upsert: true
        });

      if (uploadError) {
        console.error("Failed to upload media file", file.name, uploadError);
      } else {
        const { data: { publicUrl } } = supabaseAdmin.storage
          .from("media")
          .getPublicUrl(filePath);
        uploadedUrls.push(publicUrl);
      }
    }
  }

  // Update milestone media column in taskid key format: {taskid:[item1_url, item2_url]}
  if (uploadedUrls.length > 0) {
    const { data: updatedMilestone, error: updateMediaError } = await supabaseAdmin
      .from("tasks")
      .update({
        media: { [milestone.id]: uploadedUrls }
      })
      .eq("id", milestone.id)
      .select()
      .single();

    if (updateMediaError) {
      console.error("Failed to update milestone media column", updateMediaError);
    } else if (updatedMilestone) {
      milestone = updatedMilestone;
    }
  }

  // Handle dependency if specified
  if (dependsOnTaskId && dependsOnTaskId !== "none" && dependsOnTaskId !== "") {
    const { error: depError } = await supabaseAdmin
      .from("task_dependencies")
      .insert({
        task_id: milestone.id,
        depends_on_task_id: dependsOnTaskId
      });

    if (depError) {
      console.error("Failed to create milestone dependency", depError);
    }
  }

  // Capture after state snapshot and sync snapshot + history
  let newStateJson: any = null;
  try {
    newStateJson = await buildProjectSnapshot(projectId);
  } catch (err) {
    console.error("Failed to build after state snapshot", err);
  }

  // Update the current snapshot in project_snapshots table
  if (newStateJson) {
    const { error: snapshotUpdateError } = await supabaseAdmin
      .from("project_snapshots")
      .upsert({
        project_id: projectId,
        snapshot_json: newStateJson,
        version: 1,
        updated_at: new Date().toISOString()
      });

    if (snapshotUpdateError) {
      console.error("Failed to sync project snapshot", snapshotUpdateError);
    }
  }

  // Add history record for audit logging with complete snapshots
  const changeSummary = `Milestone "${title}" created (Priority: ${priority}, Status: ${status})`;
  const { error: historyError } = await supabaseAdmin
    .from("project_history")
    .insert({
      project_id: projectId,
      previous_state_json: previousStateJson?.["project-manager"] || null,
      new_state_json: newStateJson?.["project-manager"] || null,
      change_summary: changeSummary,
      changed_by: user.id
    });

  if (historyError) {
    console.error("Failed to create project history record", historyError);
  }

  revalidatePath(`/projects/${projectId}`);
  return { success: true, milestone };
}

export async function updateMilestoneAction(formData: FormData) {
  const milestoneId = formData.get("milestoneId") as string;
  const projectId = formData.get("projectId") as string;
  const title = formData.get("title") as string;
  const description = formData.get("description") as string || "";
  const priority = (formData.get("priority") || "medium") as "low" | "medium" | "high";
  const status = (formData.get("status") || "todo") as "todo" | "in_progress" | "done" | "blocked";
  const deadlineStr = formData.get("deadline") as string | null;
  const dependsOnTaskId = formData.get("dependsOnTaskId") as string | null;
  const existingMediaStr = formData.get("existingMedia") as string || "[]";

  if (!milestoneId || !projectId || !title) {
    return { error: "Milestone ID, Project ID, and Title are required" };
  }

  // Authenticate user
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    return { error: "You must be logged in to manage milestones" };
  }

  const supabaseAdmin = getAdminClient();

  // Capture before state blueprint snapshot
  let previousStateJson: any = null;
  try {
    previousStateJson = await buildProjectSnapshot(projectId);
  } catch (err) {
    console.error("Failed to build before state snapshot", err);
  }

  const deadline = deadlineStr && deadlineStr.trim() !== "" ? new Date(deadlineStr).toISOString() : null;

  // Rule check: Check phase table to assign it to design or build (default: design)
  const { data: phaseRecord } = await supabaseAdmin
    .from("phase")
    .select("phase")
    .eq("projectid", projectId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const formPhase = formData.get("phase") as string;
  const calculatedPhase = formPhase === "design" || formPhase === "build" ? formPhase : (phaseRecord?.phase || "design");

  // Parse existing media URLs
  let finalMediaUrls: string[] = [];
  try {
    finalMediaUrls = JSON.parse(existingMediaStr);
  } catch {
    finalMediaUrls = [];
  }

  // Process and upload new media files
  const mediaFiles = formData.getAll("mediaFiles");
  const newUploadedUrls: string[] = [];

  for (const item of mediaFiles) {
    if (item instanceof File && item.name && item.size > 0) {
      const file = item as File;
      const buffer = Buffer.from(await file.arrayBuffer());
      const fileNameClean = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
      const filePath = `${projectId}/${milestoneId}/${Date.now()}-${fileNameClean}`;

      const { error: uploadError } = await supabaseAdmin.storage
        .from("media")
        .upload(filePath, buffer, {
          contentType: file.type,
          upsert: true
        });

      if (uploadError) {
        console.error("Failed to upload media file", file.name, uploadError);
      } else {
        const { data: { publicUrl } } = supabaseAdmin.storage
          .from("media")
          .getPublicUrl(filePath);
        newUploadedUrls.push(publicUrl);
      }
    }
  }

  // Combine remaining existing URLs and new uploaded URLs
  finalMediaUrls = [...finalMediaUrls, ...newUploadedUrls];

  // Update milestone
  const { data: milestone, error: updateError } = await supabaseAdmin
    .from("tasks")
    .update({
      title,
      description: createDescriptionJson(description),
      priority,
      status,
      deadline,
      phase: calculatedPhase,
      media: { [milestoneId]: finalMediaUrls }
    })
    .eq("id", milestoneId)
    .select()
    .single();

  if (updateError) {
    console.error("Failed to update milestone", updateError);
    return { error: `Failed to update milestone: ${updateError.message}` };
  }

  // Update dependencies: delete previous, add new if exists
  await supabaseAdmin
    .from("task_dependencies")
    .delete()
    .eq("task_id", milestoneId);

  if (dependsOnTaskId && dependsOnTaskId !== "none" && dependsOnTaskId !== "") {
    const { error: depError } = await supabaseAdmin
      .from("task_dependencies")
      .insert({
        task_id: milestoneId,
        depends_on_task_id: dependsOnTaskId
      });

    if (depError) {
      console.error("Failed to update milestone dependency", depError);
    }
  }

  // Capture after state snapshot and sync snapshot + history
  let newStateJson: any = null;
  try {
    newStateJson = await buildProjectSnapshot(projectId);
  } catch (err) {
    console.error("Failed to build after state snapshot", err);
  }

  // Update current snapshot in project_snapshots table
  if (newStateJson) {
    const { error: snapshotUpdateError } = await supabaseAdmin
      .from("project_snapshots")
      .upsert({
        project_id: projectId,
        snapshot_json: newStateJson,
        version: 1,
        updated_at: new Date().toISOString()
      });

    if (snapshotUpdateError) {
      console.error("Failed to sync project snapshot", snapshotUpdateError);
    }
  }

  // Add history record with complete snapshots
  const changeSummary = `Milestone "${title}" updated (Priority: ${priority}, Status: ${status})`;
  await supabaseAdmin
    .from("project_history")
    .insert({
      project_id: projectId,
      previous_state_json: previousStateJson?.["project-manager"] || null,
      new_state_json: newStateJson?.["project-manager"] || null,
      change_summary: changeSummary,
      changed_by: user.id
    });

  revalidatePath(`/projects/${projectId}`);
  return { success: true, milestone };
}

export async function deleteMilestoneAction(milestoneId: string, projectId: string) {
  if (!milestoneId || !projectId) {
    return { error: "Milestone ID and Project ID are required" };
  }

  // Authenticate user
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    return { error: "You must be logged in to manage milestones" };
  }

  const supabaseAdmin = getAdminClient();

  // Capture before state blueprint snapshot
  let previousStateJson: any = null;
  try {
    previousStateJson = await buildProjectSnapshot(projectId);
  } catch (err) {
    console.error("Failed to build before state snapshot", err);
  }

  // Fetch milestone info to get title for summary
  const { data: oldMilestone } = await supabaseAdmin
    .from("tasks")
    .select("title")
    .eq("id", milestoneId)
    .single();

  // Delete milestone
  const { error: deleteError } = await supabaseAdmin
    .from("tasks")
    .delete()
    .eq("id", milestoneId);

  if (deleteError) {
    console.error("Failed to delete milestone", deleteError);
    return { error: `Failed to delete milestone: ${deleteError.message}` };
  }

  // Capture after state snapshot and sync snapshot + history
  let newStateJson: any = null;
  try {
    newStateJson = await buildProjectSnapshot(projectId);
  } catch (err) {
    console.error("Failed to build after state snapshot", err);
  }

  // Update current snapshot in project_snapshots table
  if (newStateJson) {
    const { error: snapshotUpdateError } = await supabaseAdmin
      .from("project_snapshots")
      .upsert({
        project_id: projectId,
        snapshot_json: newStateJson,
        version: 1,
        updated_at: new Date().toISOString()
      });

    if (snapshotUpdateError) {
      console.error("Failed to sync project snapshot", snapshotUpdateError);
    }
  }

  // Add history record with complete snapshots
  const changeSummary = `Milestone "${oldMilestone?.title || "Unknown"}" deleted`;
  await supabaseAdmin
    .from("project_history")
    .insert({
      project_id: projectId,
      previous_state_json: previousStateJson?.["project-manager"] || null,
      new_state_json: newStateJson?.["project-manager"] || null,
      change_summary: changeSummary,
      changed_by: user.id
    });

  revalidatePath(`/projects/${projectId}`);
  return { success: true };
}
