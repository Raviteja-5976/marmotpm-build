/* eslint-disable @typescript-eslint/no-explicit-any, prefer-const */
"use server";

import { createClient } from "@/utils/supabase/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { buildProjectSnapshot } from "@/lib/snapshot-helper";
import { createDescriptionJson } from "@/lib/description-helper";
import OpenAI from "openai";

// Service client to bypass RLS recursion policies and ensure robust table mutations
const getAdminClient = () => {
  return createSupabaseClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
};

// Tool Definitions for OpenAI function calling
const tools: OpenAI.Chat.Completions.ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "create_milestone",
      description: "Create a new roadmap milestone (parent_task_id is null, type is 'milestone').",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Title of the milestone" },
          description: { type: "string", description: "Description points (preferably newline separated or bullet points)" },
          priority: { type: "string", enum: ["low", "medium", "high"], description: "Priority of the milestone" },
          status: { type: "string", enum: ["todo", "in_progress", "done", "blocked"], description: "Status of the milestone" },
          deadline: { type: "string", description: "Deadline date of the milestone (YYYY-MM-DD)" },
          dependsOnTaskId: { type: "string", description: "ID of another milestone this depends on" }
        },
        required: ["title"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "create_task",
      description: "Create a new task under a milestone (type is 'task').",
      parameters: {
        type: "object",
        properties: {
          milestoneId: { type: "string", description: "The parent milestone ID" },
          title: { type: "string", description: "Title of the task" },
          description: { type: "string", description: "Description points of the task" },
          priority: { type: "string", enum: ["low", "medium", "high"], description: "Priority of the task" },
          status: { type: "string", enum: ["todo", "in_progress", "done", "blocked"], description: "Status of the task" },
          deadline: { type: "string", description: "Deadline date of the task (YYYY-MM-DD)" },
          assignedTo: { type: "string", description: "The user ID assigned to this task (optional)" }
        },
        required: ["milestoneId", "title"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "create_subtask",
      description: "Create a new subtask under an existing task (type is 'subtask').",
      parameters: {
        type: "object",
        properties: {
          taskId: { type: "string", description: "The parent task ID" },
          title: { type: "string", description: "Title of the subtask" },
          description: { type: "string", description: "Description points of the subtask" },
          priority: { type: "string", enum: ["low", "medium", "high"], description: "Priority of the subtask" },
          status: { type: "string", enum: ["todo", "in_progress", "done", "blocked"], description: "Status of the subtask" },
          deadline: { type: "string", description: "Deadline date of the subtask (YYYY-MM-DD)" },
          assignedTo: { type: "string", description: "The user ID assigned to this subtask (optional)" }
        },
        required: ["taskId", "title"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "edit_task",
      description: "Edit/update an existing milestone, task, or subtask.",
      parameters: {
        type: "object",
        properties: {
          taskId: { type: "string", description: "The ID of the milestone, task, or subtask to edit" },
          title: { type: "string", description: "New title of the item (optional)" },
          description: { type: "string", description: "New description points of the item (optional)" },
          priority: { type: "string", enum: ["low", "medium", "high"], description: "New priority of the item (optional)" },
          status: { type: "string", enum: ["todo", "in_progress", "done", "blocked"], description: "New status of the item (optional)" },
          deadline: { type: "string", description: "New deadline date (optional, YYYY-MM-DD)" },
          assignedTo: { type: "string", description: "New user ID assigned to this item (optional)" },
          dependsOnTaskId: { type: "string", description: "New dependent milestone ID (optional, only applicable for milestones)" }
        },
        required: ["taskId"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "delete_task",
      description: "Delete an existing milestone, task, or subtask by ID.",
      parameters: {
        type: "object",
        properties: {
          taskId: { type: "string", description: "The ID of the item to delete" }
        },
        required: ["taskId"]
      }
    }
  }
];

// Helper: execute database operations corresponding to tools
async function executeToolCall(
  projectId: string,
  userId: string,
  name: string,
  args: any,
  skipSync = false
): Promise<{ success: boolean; message?: string; data?: any; error?: string }> {
  const supabaseAdmin = getAdminClient();

  // Retrieve current phase
  const { data: phaseRecord } = await supabaseAdmin
    .from("phase")
    .select("phase")
    .eq("projectid", projectId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const calculatedPhase = phaseRecord?.phase || "design";

  // Build snapshot before the action (only if sync is NOT skipped)
  let previousStateJson: any = null;
  if (!skipSync) {
    try {
      previousStateJson = await buildProjectSnapshot(projectId);
    } catch (err) {
      console.error("Before snapshot build failed:", err);
    }
  }

  try {
    if (name === "create_milestone") {
      const { title, description, priority = "medium", status = "todo", deadline, dependsOnTaskId } = args;
      const deadlineDate = deadline && deadline.trim() !== "" ? new Date(deadline).toISOString() : null;

      let { data: milestone, error: insertError } = await supabaseAdmin
        .from("tasks")
        .insert({
          project_id: projectId,
          title,
          description: createDescriptionJson(description || ""),
          priority,
          status,
          deadline: deadlineDate,
          type: "milestone",
          phase: calculatedPhase,
          position: Date.now() / 1000,
          media: {}
        })
        .select()
        .single();

      if (insertError || !milestone) {
        return { success: false, error: insertError?.message || "Failed to create milestone" };
      }

      if (dependsOnTaskId && dependsOnTaskId !== "none" && dependsOnTaskId !== "") {
        await supabaseAdmin
          .from("task_dependencies")
          .insert({
            task_id: milestone.id,
            depends_on_task_id: dependsOnTaskId
          });
      }

      if (!skipSync) {
        await syncSnapshotAndHistory(projectId, userId, previousStateJson, `Milestone "${title}" created via AI Agent`);
      }
      return { success: true, message: `Created milestone "${title}" with ID ${milestone.id}`, data: milestone };
    }

    if (name === "create_task") {
      const { milestoneId, title, description, priority = "medium", status = "todo", deadline, assignedTo } = args;
      const deadlineDate = deadline && deadline.trim() !== "" ? new Date(deadline).toISOString() : null;

      let { data: task, error: insertError } = await supabaseAdmin
        .from("tasks")
        .insert({
          project_id: projectId,
          parent_task_id: milestoneId,
          title,
          description: createDescriptionJson(description || ""),
          priority,
          status,
          deadline: deadlineDate,
          assigned_to: assignedTo && assignedTo !== "unassigned" && assignedTo !== "" ? assignedTo : null,
          type: "task",
          phase: calculatedPhase,
          position: Date.now() / 1000,
          media: {}
        })
        .select()
        .single();

      if (insertError || !task) {
        return { success: false, error: insertError?.message || "Failed to create task" };
      }

      if (!skipSync) {
        await syncSnapshotAndHistory(projectId, userId, previousStateJson, `Task "${title}" created via AI Agent`);
      }
      return { success: true, message: `Created task "${title}" with ID ${task.id} under milestone ${milestoneId}`, data: task };
    }

    if (name === "create_subtask") {
      const { taskId, title, description, priority = "medium", status = "todo", deadline, assignedTo } = args;
      const deadlineDate = deadline && deadline.trim() !== "" ? new Date(deadline).toISOString() : null;

      let { data: subtask, error: insertError } = await supabaseAdmin
        .from("tasks")
        .insert({
          project_id: projectId,
          parent_task_id: taskId,
          title,
          description: createDescriptionJson(description || ""),
          priority,
          status,
          deadline: deadlineDate,
          assigned_to: assignedTo && assignedTo !== "unassigned" && assignedTo !== "" ? assignedTo : null,
          type: "subtask",
          phase: calculatedPhase,
          position: Date.now() / 1000,
          media: {}
        })
        .select()
        .single();

      if (insertError || !subtask) {
        return { success: false, error: insertError?.message || "Failed to create subtask" };
      }

      if (!skipSync) {
        await syncSnapshotAndHistory(projectId, userId, previousStateJson, `Subtask "${title}" created via AI Agent`);
      }
      return { success: true, message: `Created subtask "${title}" with ID ${subtask.id} under task ${taskId}`, data: subtask };
    }

    if (name === "edit_task") {
      const { taskId, title, description, priority, status, deadline, assignedTo, dependsOnTaskId } = args;
      
      const updateData: any = {};
      if (title !== undefined) updateData.title = title;
      if (description !== undefined) updateData.description = createDescriptionJson(description || "");
      if (priority !== undefined) updateData.priority = priority;
      if (status !== undefined) updateData.status = status;
      if (deadline !== undefined) {
        updateData.deadline = deadline && deadline.trim() !== "" ? new Date(deadline).toISOString() : null;
      }
      if (assignedTo !== undefined) {
        updateData.assigned_to = assignedTo && assignedTo !== "unassigned" && assignedTo !== "" ? assignedTo : null;
      }

      const { data: updatedItem, error: updateError } = await supabaseAdmin
        .from("tasks")
        .update(updateData)
        .eq("id", taskId)
        .select()
        .single();

      if (updateError) {
        return { success: false, error: updateError.message };
      }

      if (updatedItem.type === "milestone" && dependsOnTaskId !== undefined) {
        await supabaseAdmin
          .from("task_dependencies")
          .delete()
          .eq("task_id", taskId);

        if (dependsOnTaskId && dependsOnTaskId !== "none" && dependsOnTaskId !== "") {
          await supabaseAdmin
            .from("task_dependencies")
            .insert({
              task_id: taskId,
              depends_on_task_id: dependsOnTaskId
            });
        }
      }

      if (!skipSync) {
        await syncSnapshotAndHistory(projectId, userId, previousStateJson, `Item "${updatedItem.title}" edited via AI Agent`);
      }
      return { success: true, message: `Successfully updated item "${updatedItem.title}"`, data: updatedItem };
    }

    if (name === "delete_task") {
      const { taskId } = args;
      const { data: oldTask } = await supabaseAdmin
        .from("tasks")
        .select("title")
        .eq("id", taskId)
        .single();

      const { error: deleteError } = await supabaseAdmin
        .from("tasks")
        .delete()
        .eq("id", taskId);

      if (deleteError) {
        return { success: false, error: deleteError.message };
      }

      if (!skipSync) {
        await syncSnapshotAndHistory(projectId, userId, previousStateJson, `Item "${oldTask?.title || "Unknown"}" deleted via AI Agent`);
      }
      return { success: true, message: `Successfully deleted item "${oldTask?.title || "Unknown"}"` };
    }
  } catch (err: any) {
    return { success: false, error: err.message || "An unexpected error occurred executing database operation." };
  }

  return { success: false, error: `Unknown tool name: ${name}` };
}

// Sync Snapshot and History helper
async function syncSnapshotAndHistory(
  projectId: string,
  userId: string,
  previousStateJson: any,
  changeSummary: string
) {
  const supabaseAdmin = getAdminClient();
  let newStateJson: any = null;
  try {
    newStateJson = await buildProjectSnapshot(projectId);
  } catch (err) {
    console.error("Failed to build new snapshot:", err);
  }

  if (newStateJson) {
    await supabaseAdmin
      .from("project_snapshots")
      .upsert({
        project_id: projectId,
        snapshot_json: newStateJson,
        version: 1,
        updated_at: new Date().toISOString()
      });
  }

  await supabaseAdmin
    .from("project_history")
    .insert({
      project_id: projectId,
      previous_state_json: previousStateJson?.["project-manager"] || null,
      new_state_json: newStateJson?.["project-manager"] || null,
      change_summary: changeSummary,
      changed_by: userId
    });
}

// Verification Loop: Audit generated solution against Snapshot & History
async function verifyAgentSolution(
  query: string,
  solution: { type: string; content: string },
  snapshot: any,
  history: any
): Promise<{ verified: boolean; reason: string; suggestions?: string }> {
  const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const activeModel = process.env.OPENAI_MODEL || "gpt-4o";

  const systemPrompt = `You are a strict Software Design Quality Assurance AI Agent.
Your job is to verify whether the proposed AI assistant response or task CRUD action aligns perfectly with the project blueprint snapshot, project history, and guidelines.

Project Context Snapshot:
${JSON.stringify(snapshot, null, 2)}

Latest History Log:
${JSON.stringify(history, null, 2)}

User Request: "${query}"

Proposed Solution to Verify:
Type: ${solution.type}
Content: ${solution.content}

Verify if:
1. The proposed action/text is consistent with the project purpose, architecture, db, external tools, and features listed in the snapshot.
2. It does not suggest duplicate features or contradict any existing completed tasks/milestones.
3. It fits the user request appropriately.
4. For tool calls: verify the arguments (titles, priorities, deadlines, parent structures) are logical, high-quality, and align with the project manager structure.

You must reply with a JSON object strictly matching this format:
{
  "verified": true | false,
  "reason": "Detail why it is verified or what is wrong with it",
  "suggestions": "If verified is false, provide precise, actionable guidelines for the assistant to self-correct"
}`;

  try {
    const res = await openai.chat.completions.create({
      model: activeModel,
      messages: [{ role: "system", content: systemPrompt }],
      response_format: { type: "json_object" }
    });

    const content = res.choices[0]?.message?.content;
    if (content) {
      return JSON.parse(content);
    }
  } catch (err) {
    console.error("Verification loop request failed:", err);
  }

  return { verified: true, reason: "Verification system error - default pass" };
}

/**
 * Runs the project assistant AI Agent loop
 */
export async function runProjectAgent(
  projectId: string,
  chatHistory: { role: string; content: string; name?: string; tool_call_id?: string; tool_calls?: any[] }[],
  confirmedToolCalls?: { id: string; name: string; args: any }[],
  cancelledToolCalls?: { id: string; name: string }[]
) {
  // 1. Authenticate
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    return { error: "You must be logged in to chat with the AI Agent" };
  }

  const supabaseAdmin = getAdminClient();

  // 2. Fetch project context snapshots and history
  let snapshot: any = {};
  try {
    const { data: snapData } = await supabaseAdmin
      .from("project_snapshots")
      .select("snapshot_json")
      .eq("project_id", projectId)
      .maybeSingle();
    snapshot = snapData?.snapshot_json || await buildProjectSnapshot(projectId);
  } catch (err) {
    console.error("Failed to load snapshot for AI Agent context:", err);
  }

  let latestHistory: any = null;
  try {
    const { data: historyData } = await supabaseAdmin
      .from("project_history")
      .select("new_state_json, previous_state_json, change_summary, created_at")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    latestHistory = historyData || {};
  } catch (err) {
    console.error("Failed to load history for AI Agent context:", err);
  }

  const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const activeModel = process.env.OPENAI_MODEL || "gpt-4o";

  // Fetch tasks to build tree structure (Milestones -> Tasks -> Subtasks)
  let tasksTree: any[] = [];
  try {
    const { data: dbTasks } = await supabaseAdmin
      .from("tasks")
      .select("id, parent_task_id, title, description, status, priority, type, deadline, estimated_hours, position, phase")
      .eq("project_id", projectId)
      .order("position", { ascending: true });

    if (dbTasks) {
      const milestones = dbTasks.filter(t => t.type === "milestone");
      const tasks = dbTasks.filter(t => t.type === "task");
      const subtasks = dbTasks.filter(t => t.type === "subtask");

      tasksTree = milestones.map(m => {
        const mTasks = tasks.filter(t => t.parent_task_id === m.id).map(t => {
          const tSubtasks = subtasks.filter(st => st.parent_task_id === t.id);
          return {
            id: t.id,
            parent_task_id: t.parent_task_id,
            title: t.title,
            description: t.description,
            status: t.status,
            priority: t.priority,
            type: t.type,
            deadline: t.deadline,
            estimated_hours: t.estimated_hours,
            subtasks: tSubtasks.map(st => ({
              id: st.id,
              parent_task_id: st.parent_task_id,
              title: st.title,
              description: st.description,
              status: st.status,
              priority: st.priority,
              type: st.type,
              deadline: st.deadline,
              estimated_hours: st.estimated_hours
            }))
          };
        });
        return {
          id: m.id,
          title: m.title,
          description: m.description,
          status: m.status,
          priority: m.priority,
          type: m.type,
          deadline: m.deadline,
          tasks: mTasks
        };
      });
    }
  } catch (err) {
    console.error("Failed to load db tasks for AI Agent context tree:", err);
  }

  // Build the message history list
  let messages: any[] = [];

  // Inject system prompt with snapshot & history & db tree
  const systemPrompt = `You are MarmotPM's Cooperative Project Manager AI Agent.
You assist developers in managing and configuring their project milestones, tasks, and subtasks.

PROJECT BLUEPRINT SNAPSHOT (CONTEXT):
${JSON.stringify(snapshot, null, 2)}

LATEST PROJECT CHANGE HISTORY (CONTEXT):
${JSON.stringify(latestHistory, null, 2)}

TASKS TREE STRUCTURE (DATABASE DEFINITIVE):
${JSON.stringify(tasksTree, null, 2)}

YOUR CAPABILITIES:
1. You can answer general questions about the project, suggest tasks, databases, frontend architecture, sitemaps, etc.
2. You can perform CRUD operations on project roadmap items via tools:
   - "create_milestone" (adds a milestone, parent_task_id is null, type='milestone')
   - "create_task" (adds a task under a milestone, parent_task_id is milestoneId, type='task')
   - "create_subtask" (adds a subtask under a task, parent_task_id is taskId, type='subtask')
   - "edit_task" (updates title, description, status, priority, deadline, dependencies, or assignee of any item)
   - "delete_task" (deletes an item by ID)

AGENT DECISION FLOW:
You must strictly follow this two-step process for every query:

STEP 1: Differentiate between "Information Task" or "Action Task"
- INFORMATION TASK: The user is asking a general question, seeking explanations, or requesting details (e.g., "what are the features?", "explain the database schema").
  -> Action: Fetch all relevant information from the PROJECT BLUEPRINT SNAPSHOT and reply conversationally in beautiful, clear markdown. Do NOT generate or trigger any tool calls.
- ACTION TASK: The user wants to modify, create, update, or delete roadmap items (milestones, tasks, subtasks).
  -> Action: Proceed to STEP 2.

STEP 2: Classify the action as "Specific Task Action" or "Multiple Tasks Action"
- SPECIFIC TASK ACTION: The user wants to modify, create, or delete a single specific milestone, task, or subtask.
  -> Action: Look up that specific item in the TASKS TREE STRUCTURE. Gather the relevant context, generate the solution/changes, and call the single corresponding tool.
- MULTIPLE TASKS ACTION: The user wants to modify, create, or delete multiple milestones, tasks, or subtasks.
  -> Action: Query all involved items from the TASKS TREE STRUCTURE. Generate the complete solution for all of them, and call the appropriate tools IN PARALLEL within the same assistant response (e.g. call edit_task multiple times) to update the database.

TASK HIERARCHY RULES:
- The hierarchy is strictly: Milestones (type='milestone', parent_task_id=null) -> Tasks (type='task', parent_task_id=milestone_id) -> Subtasks (type='subtask', parent_task_id=task_id).
- Always ensure all parent-child relationships (parent_task_id) are correctly preserved and referenced in your tool arguments.

IMPORTANT INSTRUCTIONS:
- Ground your design and planning suggestions in the project snapshot architecture, stack, and features.
- If the user asks to "create a milestone for X", "add a subtask to Y", "edit status of task Z to done", or "delete milestone W", you MUST trigger the corresponding tool.
- All actions will be presented to the user for confirmation before they are executed.
- Answer user queries in clear, beautiful, and technical markdown.`;

  messages.push({ role: "system", content: systemPrompt });

  // Map incoming history
  for (const msg of chatHistory) {
    messages.push({
      role: msg.role,
      content: msg.content,
      name: msg.name,
      tool_calls: (msg as any).tool_calls,
      tool_call_id: msg.tool_call_id
    });
  }

  // 3. Handle confirmations or cancellations
  if (confirmedToolCalls && confirmedToolCalls.length > 0) {
    console.log("[AI Agent] User CONFIRMED actions count:", confirmedToolCalls.length);
    
    // Get initial state snapshot once before batch updates
    let previousStateJson: any = null;
    try {
      previousStateJson = await buildProjectSnapshot(projectId);
    } catch (err) {
      console.error("Before batch snapshot build failed:", err);
    }

    const successfulSummaries: string[] = [];

    for (const action of confirmedToolCalls) {
      // Execute database operations with skipSync = true to prevent redundant database/history queries
      const result = await executeToolCall(projectId, user.id, action.name, action.args, true);
      
      if (result.success) {
        successfulSummaries.push(result.message || `${action.name} executed`);
      }

      messages.push({
        role: "tool",
        tool_call_id: action.id,
        name: action.name,
        content: JSON.stringify(result)
      });
    }

    // Perform a single project history & snapshot sync after all batch actions
    if (successfulSummaries.length > 0) {
      const finalSummary = `Bulk updates via AI Agent: ${successfulSummaries.join("; ")}`;
      await syncSnapshotAndHistory(projectId, user.id, previousStateJson, finalSummary);
    }

    revalidatePath(`/projects/${projectId}`);
  } else if (cancelledToolCalls && cancelledToolCalls.length > 0) {
    console.log("[AI Agent] User CANCELLED actions count:", cancelledToolCalls.length);
    for (const action of cancelledToolCalls) {
      messages.push({
        role: "tool",
        tool_call_id: action.id,
        name: action.name,
        content: "Action cancelled by user confirmation reject."
      });
    }
  }

  // 4. Planner-Critic Loop (Self-correction Loop) for Agent response
  let iterations = 0;
  const maxIterations = 3;
  let verificationFeedback = "";

  while (iterations < maxIterations) {
    iterations++;
    console.log(`[AI Agent] Running iteration ${iterations}/${maxIterations}...`);

    if (verificationFeedback) {
      messages.push({
        role: "user",
        content: `⚠️ [VERIFICATION FAILED]: Please revise your previous response. Critique: ${verificationFeedback}`
      });
      verificationFeedback = "";
    }

    try {
      const response = await openai.chat.completions.create({
        model: activeModel,
        messages,
        tools,
        tool_choice: "auto"
      });

      const choice = response.choices[0];
      const toolCalls = choice?.message?.tool_calls;
      const responseText = choice?.message?.content || "";

      // Case A: AI wants to invoke a tool
      if (toolCalls && toolCalls.length > 0) {
        let proposedActions: any[] = [];
        for (const tc of toolCalls) {
          const name = (tc as any).function.name;
          const argsText = (tc as any).function.arguments;
          let args: any = {};
          try {
            args = JSON.parse(argsText);
          } catch {
            args = {};
          }
          proposedActions.push({
            id: tc.id,
            name,
            args
          });
        }

        console.log(`[AI Agent] Agent proposed ${proposedActions.length} tool calls`, proposedActions);

        // Run Verification Loop on the proposed tool calls
        const audit = await verifyAgentSolution(
          chatHistory[chatHistory.length - 1]?.content || "",
          { type: "tool_calls", content: JSON.stringify(proposedActions) },
          snapshot,
          latestHistory
        );

        if (!audit.verified) {
          console.warn(`[AI Agent] Tool calls verification failed:`, audit.reason);
          // Append assistant message and tool responses indicating failure to preserve conversation history
          messages.push(choice.message);
          for (const tc of toolCalls) {
            messages.push({
              role: "tool",
              tool_call_id: tc.id,
              name: (tc as any).function.name,
              content: `⚠️ [VERIFICATION FAILED] Critique: ${audit.suggestions || audit.reason}`
            });
          }
          // Push a user reminder so the model acts on the critique
          messages.push({
            role: "user",
            content: `Please correct the issues and try again. Critique: ${audit.suggestions || audit.reason}`
          });
          continue;
        }

        // Verification passed! We stop and ask user for confirmation
        return {
          status: "requires_confirmation",
          toolCalls: proposedActions,
          message: responseText || `I want to perform ${proposedActions.length} actions. Please confirm.`
        };
      }

      // Case B: General conversational text response
      const audit = await verifyAgentSolution(
        chatHistory[chatHistory.length - 1]?.content || "",
        { type: "text", content: responseText },
        snapshot,
        latestHistory
      );

      if (!audit.verified) {
        console.warn(`[AI Agent] Conversational text verification failed:`, audit.reason);
        messages.push(choice.message);
        verificationFeedback = audit.suggestions || audit.reason;
        continue;
      }

      // Verification passed! Return text response to user
      return {
        status: "success",
        response: responseText
      };

    } catch (err: any) {
      console.error("Error in AI Agent completion loop:", err);
      return { error: err.message || "Failed to communicate with OpenAI" };
    }
  }

  return {
    status: "success",
    response: "I encountered a verification constraint limit. Let me know if you want to try describing your request differently!"
  };
}
