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

export async function createTaskAction(formData: FormData) {
  const projectId = formData.get("projectId") as string;
  const milestoneId = formData.get("milestoneId") as string;
  const title = formData.get("title") as string;
  const description = formData.get("description") as string || "";
  const priority = (formData.get("priority") || "medium") as "low" | "medium" | "high";
  const status = (formData.get("status") || "todo") as "todo" | "in_progress" | "done" | "blocked";
  const deadlineStr = formData.get("deadline") as string | null;
  const assignedTo = formData.get("assignedTo") as string | null;

  if (!projectId || !milestoneId || !title) {
    return { error: "Project ID, Milestone ID, and Title are required" };
  }

  // Authenticate user
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    return { error: "You must be logged in to manage tasks" };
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

  // Insert task under the milestone (parent_task_id = milestoneId, type = 'task')
  let { data: task, error: insertError } = await supabaseAdmin
    .from("tasks")
    .insert({
      project_id: projectId,
      parent_task_id: milestoneId,
      title,
      description: createDescriptionJson(description),
      priority,
      status,
      deadline,
      assigned_to: assignedTo && assignedTo !== "unassigned" && assignedTo !== "" ? assignedTo : null,
      type: "task",
      phase: calculatedPhase,
      position: Date.now() / 1000,
      media: {}
    })
    .select()
    .single();

  if (insertError || !task) {
    console.error("Failed to create task", insertError);
    return { error: `Failed to create task in database: ${insertError?.message || "Unknown error"}` };
  }

  // Process and upload media files to Supabase Storage bucket 'media'
  const mediaFiles = formData.getAll("mediaFiles");
  const uploadedUrls: string[] = [];

  for (const item of mediaFiles) {
    if (item instanceof File && item.name && item.size > 0) {
      const file = item as File;
      const buffer = Buffer.from(await file.arrayBuffer());
      const fileNameClean = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
      const filePath = `${projectId}/${task.id}/${Date.now()}-${fileNameClean}`;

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

  // Update task media column
  if (uploadedUrls.length > 0) {
    const { data: updatedTask, error: updateMediaError } = await supabaseAdmin
      .from("tasks")
      .update({
        media: { [task.id]: uploadedUrls }
      })
      .eq("id", task.id)
      .select()
      .single();

    if (updateMediaError) {
      console.error("Failed to update task media column", updateMediaError);
    } else if (updatedTask) {
      task = updatedTask;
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

  // Add history record for audit logging with complete snapshots
  const changeSummary = `Task "${title}" created under Milestone (Phase: ${calculatedPhase}, Priority: ${priority})`;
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

  revalidatePath(`/projects/${projectId}/milestones/${milestoneId}`);
  return { success: true, task };
}

export async function createSubtaskAction(formData: FormData) {
  const projectId = formData.get("projectId") as string;
  const milestoneId = formData.get("milestoneId") as string;
  const taskId = formData.get("taskId") as string;
  const title = formData.get("title") as string;
  const description = formData.get("description") as string || "";
  const priority = (formData.get("priority") || "medium") as "low" | "medium" | "high";
  const status = (formData.get("status") || "todo") as "todo" | "in_progress" | "done" | "blocked";
  const deadlineStr = formData.get("deadline") as string | null;
  const assignedTo = formData.get("assignedTo") as string | null;

  if (!projectId || !milestoneId || !taskId || !title) {
    return { error: "Project ID, Milestone ID, Task ID, and Title are required" };
  }

  // Authenticate user
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    return { error: "You must be logged in to manage tasks" };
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

  // Insert subtask under the task (parent_task_id = taskId, type = 'subtask')
  let { data: subtask, error: insertError } = await supabaseAdmin
    .from("tasks")
    .insert({
      project_id: projectId,
      parent_task_id: taskId,
      title,
      description: createDescriptionJson(description),
      priority,
      status,
      deadline,
      assigned_to: assignedTo && assignedTo !== "unassigned" && assignedTo !== "" ? assignedTo : null,
      type: "subtask",
      phase: calculatedPhase,
      position: Date.now() / 1000,
      media: {}
    })
    .select()
    .single();

  if (insertError || !subtask) {
    console.error("Failed to create subtask", insertError);
    return { error: `Failed to create subtask in database: ${insertError?.message || "Unknown error"}` };
  }

  // Process and upload media files to Supabase Storage bucket 'media'
  const mediaFiles = formData.getAll("mediaFiles");
  const uploadedUrls: string[] = [];

  for (const item of mediaFiles) {
    if (item instanceof File && item.name && item.size > 0) {
      const file = item as File;
      const buffer = Buffer.from(await file.arrayBuffer());
      const fileNameClean = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
      const filePath = `${projectId}/${subtask.id}/${Date.now()}-${fileNameClean}`;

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

  // Update subtask media column
  if (uploadedUrls.length > 0) {
    const { data: updatedSubtask, error: updateMediaError } = await supabaseAdmin
      .from("tasks")
      .update({
        media: { [subtask.id]: uploadedUrls }
      })
      .eq("id", subtask.id)
      .select()
      .single();

    if (updateMediaError) {
      console.error("Failed to update subtask media column", updateMediaError);
    } else if (updatedSubtask) {
      subtask = updatedSubtask;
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

  // Add history record for audit logging with complete snapshots
  const changeSummary = `Subtask "${title}" created under Task (Phase: ${calculatedPhase}, Priority: ${priority})`;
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

  revalidatePath(`/projects/${projectId}/milestones/${milestoneId}`);
  return { success: true, subtask };
}

export async function updateTaskAction(formData: FormData) {
  const taskId = formData.get("taskId") as string;
  const projectId = formData.get("projectId") as string;
  const milestoneId = formData.get("milestoneId") as string;
  const title = formData.get("title") as string;
  const description = formData.get("description") as string || "";
  const priority = (formData.get("priority") || "medium") as "low" | "medium" | "high";
  const status = (formData.get("status") || "todo") as "todo" | "in_progress" | "done" | "blocked";
  const deadlineStr = formData.get("deadline") as string | null;
  const assignedTo = formData.get("assignedTo") as string | null;
  const existingMediaStr = formData.get("existingMedia") as string || "[]";

  if (!taskId || !projectId || !milestoneId || !title) {
    return { error: "Task ID, Project ID, Milestone ID, and Title are required" };
  }

  // Authenticate user
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    return { error: "You must be logged in to manage tasks" };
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
      const filePath = `${projectId}/${taskId}/${Date.now()}-${fileNameClean}`;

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

  // Update task/subtask
  const { data: task, error: updateError } = await supabaseAdmin
    .from("tasks")
    .update({
      title,
      description: createDescriptionJson(description),
      priority,
      status,
      deadline,
      assigned_to: assignedTo && assignedTo !== "unassigned" && assignedTo !== "" ? assignedTo : null,
      phase: calculatedPhase,
      media: { [taskId]: finalMediaUrls }
    })
    .eq("id", taskId)
    .select()
    .single();

  if (updateError) {
    console.error("Failed to update task", updateError);
    return { error: `Failed to update task: ${updateError.message}` };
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
  const changeSummary = `Task/Subtask "${title}" updated (Status: ${status})`;
  await supabaseAdmin
    .from("project_history")
    .insert({
      project_id: projectId,
      previous_state_json: previousStateJson?.["project-manager"] || null,
      new_state_json: newStateJson?.["project-manager"] || null,
      change_summary: changeSummary,
      changed_by: user.id
    });

  revalidatePath(`/projects/${projectId}/milestones/${milestoneId}`);
  return { success: true, task };
}

export async function deleteTaskAction(taskId: string, projectId: string, milestoneId: string) {
  if (!taskId || !projectId || !milestoneId) {
    return { error: "Task ID, Project ID, and Milestone ID are required" };
  }

  // Authenticate user
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    return { error: "You must be logged in to manage tasks" };
  }

  const supabaseAdmin = getAdminClient();

  // Capture before state blueprint snapshot
  let previousStateJson: any = null;
  try {
    previousStateJson = await buildProjectSnapshot(projectId);
  } catch (err) {
    console.error("Failed to build before state snapshot", err);
  }

  // Fetch task info to get title for summary
  const { data: oldTask } = await supabaseAdmin
    .from("tasks")
    .select("title")
    .eq("id", taskId)
    .single();

  // Delete task
  const { error: deleteError } = await supabaseAdmin
    .from("tasks")
    .delete()
    .eq("id", taskId);

  if (deleteError) {
    console.error("Failed to delete task", deleteError);
    return { error: `Failed to delete task: ${deleteError.message}` };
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
  const changeSummary = `Task/Subtask "${oldTask?.title || "Unknown"}" deleted`;
  await supabaseAdmin
    .from("project_history")
    .insert({
      project_id: projectId,
      previous_state_json: previousStateJson?.["project-manager"] || null,
      new_state_json: newStateJson?.["project-manager"] || null,
      change_summary: changeSummary,
      changed_by: user.id
    });

  revalidatePath(`/projects/${projectId}/milestones/${milestoneId}`);
  return { success: true };
}
