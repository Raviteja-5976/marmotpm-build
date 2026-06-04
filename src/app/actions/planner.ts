"use server";

import { createClient } from "@/utils/supabase/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { buildProjectSnapshot } from "@/lib/snapshot-helper";
import { generateProjectDesignPlan, generateCompletionSuggestions } from "@/lib/agents/openai-planner";
import OpenAI from "openai";

// Service client to bypass RLS policies and ensure robust nested task creation
const getAdminClient = () => {
  return createSupabaseClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
};

export async function generateDesignTasksAction(projectId: string) {
  if (!projectId) {
    return { error: "Project ID is required" };
  }

  // 1. Authenticate the active user session
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    return { error: "You must be logged in to trigger the AI Planner Agent." };
  }

  const supabaseAdmin = getAdminClient();

  try {
    // 2. Fetch current project info (Title & Description)
    const { data: project, error: projectError } = await supabaseAdmin
      .from("projects")
      .select("*")
      .eq("id", projectId)
      .maybeSingle();

    if (projectError || !project) {
      console.error("Project fetch error:", projectError);
      return { error: "Project not found." };
    }

    // 3. Build current snapshot to serve as the template baseline
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let currentSnapshot: any = {};
    try {
      currentSnapshot = await buildProjectSnapshot(projectId);
    } catch (err) {
      console.error("Failed to build project snapshot baseline, using fallback:", err);
      currentSnapshot = { project: { id: projectId, name: project.name, description: project.description } };
    }

    // 4. Invoke the Cooperative AI Agent Loop (Planner + Critic) in features mode
    console.log(`[Server Action] Invoking cooperative AI Agents for features milestone: "${project.name}"`);
    const planResult = await generateProjectDesignPlan(
      project.name,
      project.description || "",
      currentSnapshot,
      "features"
    );

    if (!planResult || !planResult.milestones || planResult.milestones.length === 0) {
      return { error: "AI Planner failed to generate Features milestone." };
    }

    // Capture snapshot baseline for audit logging
    const previousSnapshotState = currentSnapshot;

    // 5. Populate milestones, tasks, and subtasks in the database sequentially
    let offset = 0;
    for (const mPlan of planResult.milestones) {
      offset += 10;
      
      // A. Insert Milestone
      const { data: milestone, error: milestoneError } = await supabaseAdmin
        .from("tasks")
        .insert({
          project_id: projectId,
          title: mPlan.title,
          description: { taskid: mPlan.description },
          type: "milestone",
          phase: "design",
          priority: "medium",
          status: "todo",
          assigned_to: user.id,
          position: (Date.now() / 1000) + offset,
          media: {}
        })
        .select()
        .single();

      if (milestoneError || !milestone) {
        console.error("Failed to insert AI milestone:", milestoneError);
        continue;
      }

      // B. Insert Milestone Tasks
      for (const tPlan of mPlan.tasks) {
        offset += 10;
        const { data: task, error: taskError } = await supabaseAdmin
          .from("tasks")
          .insert({
            project_id: projectId,
            parent_task_id: milestone.id,
            title: tPlan.title,
            description: { taskid: tPlan.description },
            type: "task",
            phase: "design",
            priority: tPlan.priority || "medium",
            estimated_hours: tPlan.estimated_hours || 0,
            status: "todo",
            assigned_to: user.id,
            position: (Date.now() / 1000) + offset,
            media: {}
          })
          .select()
          .single();

        if (taskError || !task) {
          console.error("Failed to insert AI task:", taskError);
          continue;
        }

        // C. Insert Task Subtasks
        for (const stPlan of tPlan.subtasks) {
          offset += 10;
          const { error: subtaskError } = await supabaseAdmin
            .from("tasks")
            .insert({
              project_id: projectId,
              parent_task_id: task.id,
              title: stPlan.title,
              description: { taskid: stPlan.description },
              type: "subtask",
              phase: "design",
              priority: "medium",
              estimated_hours: stPlan.estimated_hours || 0,
              status: "todo",
              assigned_to: user.id,
              position: (Date.now() / 1000) + offset,
              media: {}
            });

          if (subtaskError) {
            console.error("Failed to insert AI subtask:", subtaskError);
          }
        }
      }
    }

    // 6. Build the fresh blueprint snapshot of the project with new tasks
    console.log("[Server Action] Synchronizing project snapshots...");
    const updatedSnapshot = await buildProjectSnapshot(projectId);

    // Upsert snapshot into database
    const { error: snapshotError } = await supabaseAdmin
      .from("project_snapshots")
      .upsert({
        project_id: projectId,
        snapshot_json: updatedSnapshot,
        version: 1,
        updated_at: new Date().toISOString()
      });

    if (snapshotError) {
      console.error("Failed to save updated snapshot:", snapshotError);
    }

    // 7. Insert Audit Log History record
    const { error: historyError } = await supabaseAdmin
      .from("project_history")
      .insert({
        project_id: projectId,
        previous_state_json: previousSnapshotState?.["project-manager"] || null,
        new_state_json: updatedSnapshot?.["project-manager"] || null,
        change_summary: "AI Planner Agent successfully auto-generated verified design-phase Features milestone.",
        changed_by: user.id
      });

    if (historyError) {
      console.error("Failed to write to project history:", historyError);
    }

    // Revalidate paths to refresh Next.js cache
    revalidatePath(`/projects/${projectId}`);

    return { success: true };
  } catch (error) {
    console.error("Error in generateDesignTasksAction:", error);
    return {
      error: "An unexpected error occurred while generating project plan.",
      details: error instanceof Error ? error.message : String(error)
    };
  }
}

export async function generateRemainingDesignTasksAction(projectId: string) {
  if (!projectId) {
    return { error: "Project ID is required" };
  }

  // 1. Authenticate the active user session
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    return { error: "You must be logged in to trigger the AI Planner Agent." };
  }

  const supabaseAdmin = getAdminClient();

  try {
    // 2. Fetch current project info (Title & Description)
    const { data: project, error: projectError } = await supabaseAdmin
      .from("projects")
      .select("*")
      .eq("id", projectId)
      .maybeSingle();

    if (projectError || !project) {
      console.error("Project fetch error:", projectError);
      return { error: "Project not found." };
    }

    // 3. Build current snapshot to serve as the template baseline (with completed features info)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let currentSnapshot: any = {};
    try {
      currentSnapshot = await buildProjectSnapshot(projectId);
    } catch (err) {
      console.error("Failed to build project snapshot baseline, using fallback:", err);
      currentSnapshot = { project: { id: projectId, name: project.name, description: project.description } };
    }

    // 4. Invoke the Cooperative AI Agent Loop (Planner + Critic) in remaining mode
    console.log(`[Server Action] Invoking cooperative AI Agents for remaining milestones: "${project.name}"`);
    const planResult = await generateProjectDesignPlan(
      project.name,
      project.description || "",
      currentSnapshot,
      "remaining"
    );

    if (!planResult || !planResult.milestones || planResult.milestones.length === 0) {
      return { error: "AI Planner failed to generate remaining milestones." };
    }

    // Capture snapshot baseline for audit logging
    const previousSnapshotState = currentSnapshot;

    // 5. Populate milestones, tasks, and subtasks in the database sequentially
    let offset = 0;
    for (const mPlan of planResult.milestones) {
      offset += 10;
      
      // A. Insert Milestone
      const { data: milestone, error: milestoneError } = await supabaseAdmin
        .from("tasks")
        .insert({
          project_id: projectId,
          title: mPlan.title,
          description: { taskid: mPlan.description },
          type: "milestone",
          phase: "design",
          priority: "medium",
          status: "todo",
          assigned_to: user.id,
          position: (Date.now() / 1000) + offset,
          media: {}
        })
        .select()
        .single();

      if (milestoneError || !milestone) {
        console.error("Failed to insert AI milestone:", milestoneError);
        continue;
      }

      // B. Insert Milestone Tasks
      for (const tPlan of mPlan.tasks) {
        offset += 10;
        const { data: task, error: taskError } = await supabaseAdmin
          .from("tasks")
          .insert({
            project_id: projectId,
            parent_task_id: milestone.id,
            title: tPlan.title,
            description: { taskid: tPlan.description },
            type: "task",
            phase: "design",
            priority: tPlan.priority || "medium",
            estimated_hours: tPlan.estimated_hours || 0,
            status: "todo",
            assigned_to: user.id,
            position: (Date.now() / 1000) + offset,
            media: {}
          })
          .select()
          .single();

        if (taskError || !task) {
          console.error("Failed to insert AI task:", taskError);
          continue;
        }

        // C. Insert Task Subtasks
        for (const stPlan of tPlan.subtasks) {
          offset += 10;
          const { error: subtaskError } = await supabaseAdmin
            .from("tasks")
            .insert({
              project_id: projectId,
              parent_task_id: task.id,
              title: stPlan.title,
              description: { taskid: stPlan.description },
              type: "subtask",
              phase: "design",
              priority: "medium",
              estimated_hours: stPlan.estimated_hours || 0,
              status: "todo",
              assigned_to: user.id,
              position: (Date.now() / 1000) + offset,
              media: {}
            });

          if (subtaskError) {
            console.error("Failed to insert AI subtask:", subtaskError);
          }
        }
      }
    }

    // 6. Build the fresh blueprint snapshot of the project with new tasks
    console.log("[Server Action] Synchronizing project snapshots...");
    const updatedSnapshot = await buildProjectSnapshot(projectId);

    // Upsert snapshot into database
    const { error: snapshotError } = await supabaseAdmin
      .from("project_snapshots")
      .upsert({
        project_id: projectId,
        snapshot_json: updatedSnapshot,
        version: 1,
        updated_at: new Date().toISOString()
      });

    if (snapshotError) {
      console.error("Failed to save updated snapshot:", snapshotError);
    }

    // 7. Insert Audit Log History record
    const { error: historyError } = await supabaseAdmin
      .from("project_history")
      .insert({
        project_id: projectId,
        previous_state_json: previousSnapshotState?.["project-manager"] || null,
        new_state_json: updatedSnapshot?.["project-manager"] || null,
        change_summary: "AI Planner Agent successfully auto-generated verified design-phase remaining milestones (Architecture, Services, UI, Database, Tools, Extensions).",
        changed_by: user.id
      });

    if (historyError) {
      console.error("Failed to write to project history:", historyError);
    }

    // Revalidate paths to refresh Next.js cache
    revalidatePath(`/projects/${projectId}`);

    return { success: true };
  } catch (error) {
    console.error("Error in generateRemainingDesignTasksAction:", error);
    return {
      error: "An unexpected error occurred while generating remaining project plan.",
      details: error instanceof Error ? error.message : String(error)
    };
  }
}

/**
 * Check if the project design phase is complete and construct the finalized project snapshot.
 */
export async function verifyDesignPhaseAction(projectId: string) {
  if (!projectId) {
    return { error: "Project ID is required" };
  }

  // Authenticate user session
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    return { error: "You must be logged in to verify the design phase." };
  }

  const supabaseAdmin = getAdminClient();

  try {
    // 1. Fetch project details
    const { data: project } = await supabaseAdmin
      .from("projects")
      .select("*")
      .eq("id", projectId)
      .single();

    if (!project) {
      return { error: "Project not found" };
    }

    // 2. Build the snapshot
    const snapshot = await buildProjectSnapshot(projectId);

    // 3. Fetch all tasks under this project
    const { data: tasks } = await supabaseAdmin
      .from("tasks")
      .select("*")
      .eq("project_id", projectId);

    const taskList = tasks || [];
    const designTasks = taskList.filter(t => t.phase === "design");

    // 4. Verify that all design phase tasks are marked as "done"
    const incompleteTasks = designTasks.filter(t => t.status !== "done");

    if (incompleteTasks.length > 0) {
      return {
        success: false,
        verified: false,
        message: `Incomplete design phase tasks found! You must mark all design tasks as "done" before finalization. Incomplete task: "${incompleteTasks[0].title}"`
      };
    }

    // 5. Invoke OpenAI to perform a final semantic audit on the snapshot contents
    console.log(`[Server Action] Verifying project design snapshot semantic completion via AI Agent...`);
    
    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const auditPrompt = `You are a Senior Systems Architect AI Agent tasked with auditing a software design phase snapshot.
Your goal is to semantically review the snapshot schema content and verify that all necessary planning data has been gathered.

Check if:
1. Under "project": the metadata description, tags, type, etc. are reasonably specified.
2. Under "team": project members are correctly mapped with roles and skills.
3. Under "architecture": architectural style and language choice have been populated.
4. Under "services": services, SDKs, and internal/external dependencies are filled out.
5. Under "ui": Sitemap, layout-descriptions, design systems, and page components are specified.
6. Under "databases": primary and secondary database choices, collection fields, indices, and schemas are defined.
7. Under "versions" & "externalTools": version releases, feature descriptions, external APIs, API keys, and documentation are gathered.

Review the following full snapshot:
${JSON.stringify(snapshot, null, 2)}

Provide a strict JSON output matching this structure:
{
  "complete": true | false,
  "reason": "Clear explanation of audit outcome",
  "missingFields": ["list of missing or incomplete aspects if complete is false"]
}`;

    const auditResponse = await openai.chat.completions.create({
      model: process.env.OPENAI_MODEL || "gpt-4o",
      messages: [{ role: "user", content: auditPrompt }],
      response_format: { type: "json_object" }
    });

    const auditContent = auditResponse.choices[0]?.message?.content;
    if (!auditContent) {
      return { error: "AI Audit failed to respond." };
    }

    const auditResult = JSON.parse(auditContent);

    if (!auditResult.complete) {
      return {
        success: false,
        verified: false,
        message: `Design Snapshot Audit Failed: ${auditResult.reason}`,
        missingFields: auditResult.missingFields
      };
    }

    // 6. If verified, transition project phase from 'design' to 'build'
    console.log("[Server Action] Audit passed! Updating project phase to 'build'...");
    
    const { error: phaseError } = await supabaseAdmin
      .from("phase")
      .insert({
        projectid: projectId,
        phase: "build"
      });

    if (phaseError) {
      console.error("Failed to transition project phase:", phaseError);
    }

    // Update status in project details
    await supabaseAdmin
      .from("projects")
      .update({ status: "active", updated_at: new Date().toISOString() })
      .eq("id", projectId);

    // Save finalized snapshot version in project_snapshots
    const finalizedSnapshot = await buildProjectSnapshot(projectId);
    
    const { error: finalSnapshotError } = await supabaseAdmin
      .from("project_snapshots")
      .upsert({
        project_id: projectId,
        snapshot_json: finalizedSnapshot,
        version: 2, // Upgrade to version 2 (Build-ready snapshot!)
        updated_at: new Date().toISOString()
      });

    if (finalSnapshotError) {
      console.error("Failed to persist final build snapshot:", finalSnapshotError);
    }

    // Add Audit Log history entry
    await supabaseAdmin
      .from("project_history")
      .insert({
        project_id: projectId,
        previous_state_json: snapshot?.["project-manager"] || null,
        new_state_json: finalizedSnapshot?.["project-manager"] || null,
        change_summary: "AI Auditor verified all design specifications as 100% complete. Project officially transitioned from 'design' phase to 'build' phase.",
        changed_by: user.id
      });

    revalidatePath(`/projects/${projectId}`);

    return {
      success: true,
      verified: true,
      message: "Congratulations! The AI Agent has successfully verified all design specifications. Your project is now transitioned to the BUILD phase!"
    };
  } catch (err) {
    console.error("Error in verifyDesignPhaseAction:", err);
    return {
      error: "An unexpected error occurred during phase verification.",
      details: err instanceof Error ? err.message : String(err)
    };
  }
}

export async function generateCompletionSuggestionsAction(
  projectId: string,
  itemId: string,
  itemType: "milestone" | "task" | "subtask",
  userQuery?: string
) {
  if (!projectId || !itemId || !itemType) {
    return { error: "Missing required parameters" };
  }

  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    return { error: "You must be logged in to use the AI assistant." };
  }

  const supabaseAdmin = getAdminClient();

  try {
    // Fetch project details
    const { data: project, error: projectError } = await supabaseAdmin
      .from("projects")
      .select("*")
      .eq("id", projectId)
      .maybeSingle();

    if (projectError || !project) {
      return { error: "Project not found." };
    }

    // Fetch snapshot
    const snapshot = await buildProjectSnapshot(projectId);

    // Fetch the active item's current details
    const { data: activeItem, error: itemError } = await supabaseAdmin
      .from("tasks")
      .select("*")
      .eq("id", itemId)
      .maybeSingle();

    if (itemError || !activeItem) {
      return { error: "Roadmap item not found." };
    }

    // Get parent item details if appropriate
    let parentItemTitle = undefined;
    if (activeItem.parent_task_id) {
      const { data: parentItem } = await supabaseAdmin
        .from("tasks")
        .select("title")
        .eq("id", activeItem.parent_task_id)
        .maybeSingle();
      if (parentItem) {
        parentItemTitle = parentItem.title;
      }
    }

    const { parseDescription } = await import("@/lib/description-helper");
    const currentDescriptionPoints = parseDescription(activeItem.description);

    // Trigger cooperative AI agent suggestions loop
    console.log(`[Server Action] Generating verified completion suggestions for ${itemType} "${activeItem.title}"`);
    const result = await generateCompletionSuggestions(
      project.name,
      project.description || "",
      project.type || "other",
      project.purpose || "other",
      snapshot,
      activeItem.title,
      currentDescriptionPoints,
      itemType,
      parentItemTitle,
      userQuery
    );

    return { success: true, suggestions: result.suggestions };
  } catch (err) {
    console.error("Error in generateCompletionSuggestionsAction:", err);
    return {
      error: "An unexpected error occurred while generating suggestions.",
      details: err instanceof Error ? err.message : String(err)
    };
  }
}

export async function appendTaskDescriptionAction(
  projectId: string,
  taskId: string,
  milestoneId: string,
  pointsToAppend: string[]
) {
  if (!projectId || !taskId || !milestoneId || !pointsToAppend || pointsToAppend.length === 0) {
    return { error: "Missing required parameters" };
  }

  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    return { error: "You must be logged in to manage tasks." };
  }

  const supabaseAdmin = getAdminClient();

  try {
    // Fetch the active task
    const { data: activeItem, error: itemError } = await supabaseAdmin
      .from("tasks")
      .select("*")
      .eq("id", taskId)
      .maybeSingle();

    if (itemError || !activeItem) {
      return { error: "Task not found." };
    }

    // Capture previous state blueprint snapshot
    let previousStateJson: unknown = null;
    try {
      previousStateJson = await buildProjectSnapshot(projectId);
    } catch (err) {
      console.error("Failed to build before state snapshot", err);
    }

    // Merge points
    const { parseDescription, createDescriptionJson } = await import("@/lib/description-helper");
    const currentPoints = parseDescription(activeItem.description);
    const updatedPoints = [...currentPoints, ...pointsToAppend];
    const updatedDescriptionText = updatedPoints.join("\n");

    // Update task
    const { data: task, error: updateError } = await supabaseAdmin
      .from("tasks")
      .update({
        description: createDescriptionJson(updatedDescriptionText)
      })
      .eq("id", taskId)
      .select()
      .single();

    if (updateError) {
      console.error("Failed to append task description", updateError);
      return { error: `Failed to update task: ${updateError.message}` };
    }

    // Synchronize project snapshots
    const newStateJson = await buildProjectSnapshot(projectId);
    await supabaseAdmin
      .from("project_snapshots")
      .upsert({
        project_id: projectId,
        snapshot_json: newStateJson,
        version: 1,
        updated_at: new Date().toISOString()
      });

    // Add history record for audit logging
    const changeSummary = `Appended ${pointsToAppend.length} AI suggested specification points to Task/Subtask "${activeItem.title}" description`;
    await supabaseAdmin
      .from("project_history")
      .insert({
        project_id: projectId,
        previous_state_json: (previousStateJson as Record<string, unknown>)?.[
          "project-manager"
        ] || null,
        new_state_json: (newStateJson as Record<string, unknown>)?.[
          "project-manager"
        ] || null,
        change_summary: changeSummary,
        changed_by: user.id
      });

    revalidatePath(`/projects/${projectId}/milestones/${milestoneId}`);
    revalidatePath(`/projects/${projectId}`);

    return { success: true, task };
  } catch (err) {
    console.error("Error in appendTaskDescriptionAction:", err);
    return {
      error: "An unexpected error occurred while appending task description.",
      details: err instanceof Error ? err.message : String(err)
    };
  }
}
