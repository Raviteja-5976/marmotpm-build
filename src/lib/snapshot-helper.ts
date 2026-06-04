/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from "fs";
import path from "path";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { formatDescriptionToText } from "@/lib/description-helper";

function getAdminClient() {
  return createSupabaseClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

function getExtensionForType(type: string | null | undefined): { key: string; data: any } {
  if (!type) return { key: "other", data: {} };
  const t = type.toLowerCase().trim();
  let filename = "other.json";
  let key = "other";

  if (t === "webapp") {
    filename = "webapp.json";
    key = "webapp";
  } else if (t === "aiml project" || t === "aiml") {
    filename = "aiml.json";
    key = "aiml";
  } else if (t === "automation") {
    filename = "automation.json";
    key = "automation";
  } else if (t === "system software") {
    filename = "systemsoftware.json";
    key = "systemsoftware";
  } else if (t === "mobile application" || t === "application") {
    filename = "application.json";
    key = "application";
  }

  try {
    const extPath = path.join(process.cwd(), "extensions", filename);
    if (fs.existsSync(extPath)) {
      const content = JSON.parse(fs.readFileSync(extPath, "utf8"));
      return { key, data: content.extensions?.[key] || {} };
    }
  } catch (error) {
    console.error("Failed to load extension file", filename, error);
  }
  return { key: "other", data: {} };
}

export async function buildProjectSnapshot(projectId: string): Promise<any> {
  const supabaseAdmin = getAdminClient();

  // 1. Fetch project details
  const { data: project, error: projectError } = await supabaseAdmin
    .from("projects")
    .select("*")
    .eq("id", projectId)
    .maybeSingle();

  if (projectError || !project) {
    throw new Error(`Project not found: ${projectId}`);
  }

  // 2. Load the project blueprint as a base
  const blueprintPath = path.join(process.cwd(), "project-blueprint.json");
  let blueprint: any = {};
  try {
    blueprint = JSON.parse(fs.readFileSync(blueprintPath, "utf8"));
  } catch (err) {
    console.error("Failed to read project-blueprint.json", err);
    blueprint = {
      project: {},
      team: [],
      architecture: {},
      services: [],
      ui: {},
      databases: {},
      externalTools: [],
      versions: {
        v1: {
          name: "",
          description: "",
          features: [
            {
              id: "",
              name: "",
              description: ""
            }
          ]
        }
      },
      codebase: {},
      "project-manager": {
        versions: [
          {
            versionId: "",
            name: "",
            phase: "",
            milestones: [
              {
                id: "",
                name: "",
                description: "",
                deadline: "",
                status: "not-started",
                progress: 0,
                notes: "",
                media: [],
                tasks: [
                  {
                    id: "",
                    name: "",
                    description: "",
                    deadline: "",
                    assignTo: "",
                    status: "not-started",
                    progress: 0,
                    priority: "high",
                    estimatedHours: 0,
                    dependencies: [],
                    blockedBy: [],
                    notes: "",
                    media: [],
                    subtasks: [
                      {
                        id: "",
                        name: "",
                        description: "",
                        deadline: "",
                        assignTo: "",
                        status: "not-started",
                        progress: 0,
                        estimatedHours: 0,
                        dependencies: [],
                        media: [],
                        notes: ""
                      }
                    ]
                  }
                ]
              }
            ]
          }
        ]
      },
      extensions: {}
    };
  }

  // 3. Populate project details
  blueprint.project = {
    id: project.id,
    name: project.name || "",
    description: project.description || "",
    type: project.type || "other",
    for: project.purpose || "Other",
    status: "Planning",
    tags: []
  };

  // 4. Merge extensions
  const ext = getExtensionForType(project.type);
  blueprint.extensions = {
    [ext.key]: ext.data
  };

  // 5. Fetch project phase from 'phase' table
  const { data: phaseRecord } = await supabaseAdmin
    .from("phase")
    .select("phase")
    .eq("projectid", projectId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const currentPhaseName = phaseRecord?.phase || "design";

  // 6. Fetch milestones, tasks, and subtasks
  const { data: allTasks } = await supabaseAdmin
    .from("tasks")
    .select("*")
    .eq("project_id", projectId)
    .order("position", { ascending: true });

  const tasksList = allTasks || [];

  // Group milestones, tasks, subtasks
  const milestonesDb = tasksList.filter(t => t.type === "milestone");
  const tasksDb = tasksList.filter(t => t.type === "task");
  const subtasksDb = tasksList.filter(t => t.type === "subtask");

  // Fetch all dependencies to map them
  const { data: allDeps } = await supabaseAdmin
    .from("task_dependencies")
    .select("task_id, depends_on_task_id");

  const depMap = new Map<string, string[]>();
  if (allDeps) {
    for (const dep of allDeps) {
      if (!depMap.has(dep.task_id)) {
        depMap.set(dep.task_id, []);
      }
      depMap.get(dep.task_id)!.push(dep.depends_on_task_id);
    }
  }

  // Build milestones tree matching project-blueprint.json exact format
  const milestonesJson = milestonesDb.map(m => {
    const milestoneTasks = tasksDb.filter(t => t.parent_task_id === m.id);
    
    // Calculate milestone progress
    let progress = 0;
    if (milestoneTasks.length > 0) {
      const completed = milestoneTasks.filter(t => t.status === "done").length;
      progress = Math.round((completed / milestoneTasks.length) * 100);
    } else {
      progress = m.status === "done" ? 100 : (m.status === "in_progress" ? 50 : 0);
    }

    // Extract media URLs from tasks.media column: DB format is { [taskId]: [urls] }
    const mMedia = m.media && typeof m.media === "object" && m.media[m.id] ? m.media[m.id] : [];

    return {
      id: m.id,
      name: m.title,
      description: formatDescriptionToText(m.description),
      deadline: m.deadline ? new Date(m.deadline).toISOString().split("T")[0] : "",
      status: m.status || "not-started",
      progress: progress,
      notes: m.notes || "",
      media: Array.isArray(mMedia) ? mMedia : [],
      tasks: milestoneTasks.map(t => {
        const taskSubtasks = subtasksDb.filter(st => st.parent_task_id === t.id);

        let tProgress = 0;
        if (taskSubtasks.length > 0) {
          const completed = taskSubtasks.filter(st => st.status === "done").length;
          tProgress = Math.round((completed / taskSubtasks.length) * 100);
        } else {
          tProgress = t.status === "done" ? 100 : (t.status === "in_progress" ? 50 : 0);
        }

        const tMedia = t.media && typeof t.media === "object" && t.media[t.id] ? t.media[t.id] : [];

        return {
          id: t.id,
          name: t.title,
          description: formatDescriptionToText(t.description),
          deadline: t.deadline ? new Date(t.deadline).toISOString().split("T")[0] : "",
          assignTo: t.assigned_to || "",
          status: t.status || "not-started",
          progress: tProgress,
          priority: t.priority || "high",
          estimatedHours: t.estimated_hours ? Number(t.estimated_hours) : 0,
          dependencies: depMap.get(t.id) || [],
          blockedBy: [],
          notes: t.notes || "",
          media: Array.isArray(tMedia) ? tMedia : [],
          subtasks: taskSubtasks.map(st => {
            const stMedia = st.media && typeof st.media === "object" && st.media[st.id] ? st.media[st.id] : [];

            return {
              id: st.id,
              name: st.title,
              description: formatDescriptionToText(st.description),
              deadline: st.deadline ? new Date(st.deadline).toISOString().split("T")[0] : "",
              assignTo: st.assigned_to || "",
              status: st.status || "not-started",
              progress: st.status === "done" ? 100 : (st.status === "in_progress" ? 50 : 0),
              estimatedHours: st.estimated_hours ? Number(st.estimated_hours) : 0,
              dependencies: depMap.get(st.id) || [],
              media: Array.isArray(stMedia) ? stMedia : [],
              notes: st.notes || ""
            };
          })
        };
      })
    };
  });

  // Construct project manager versions block
  blueprint["project-manager"] = {
    versions: [
      {
        versionId: "v1.0",
        name: "Version 1.0",
        phase: currentPhaseName,
        milestones: milestonesJson
      }
    ]
  };

  return blueprint;
}
