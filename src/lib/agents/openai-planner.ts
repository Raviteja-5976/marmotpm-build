import OpenAI from "openai";

// Define TypeScript interfaces for the generated structure
export interface SubtaskPlan {
  title: string;
  description: string[];
  estimated_hours: number;
}

export interface TaskPlan {
  title: string;
  description: string[];
  priority: "low" | "medium" | "high";
  estimated_hours: number;
  subtasks: SubtaskPlan[];
}

export interface MilestonePlan {
  title: string;
  description: string[];
  tasks: TaskPlan[];
}

export interface GenerationResult {
  milestones: MilestonePlan[];
}

export interface CriticReview {
  passed: boolean;
  reasoning: string;
  violations: string[];
}

// Function to get OpenAI Client using the process.env configured key
function getOpenAIClient(): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("Configuration Error: OPENAI_API_KEY is not configured in the environment.");
  }
  return new OpenAI({ apiKey });
}

/**
 * Cooperative AI Agent Loop: Planner + Critic Agents with self-correction feedback loop.
 */
export async function generateProjectDesignPlan(
  projectTitle: string,
  projectDescription: string,
  projectSnapshot: unknown,
  mode: "features" | "remaining" = "features"
): Promise<GenerationResult> {
  const openai = getOpenAIClient();
  const activeModel = process.env.OPENAI_MODEL || "gpt-4o";

  let currentPlanJson: unknown = null;
  let iterations = 0;
  const maxIterations = 3;
  let critiqueHistory: string[] = [];

  const snapshotClean = JSON.stringify(projectSnapshot, null, 2);

  // LOOP: Run generation and verification iteratively
  while (iterations < maxIterations) {
    iterations++;
    console.log(`[AI Agent] Running Planner Agent iteration ${iterations}/${maxIterations} in "${mode}" mode...`);

    // 1. Build prompt for the Planner Agent based on the generation mode
    let plannerSystemPrompt = "";
    if (mode === "features") {
      plannerSystemPrompt = `You are a Principal Software Architect AI Agent designed to create a design phase plan for software projects.
Your goal is to output a single milestone named "Features" with tasks and subtasks to guide the user in defining the project features.

CRITICAL RULES:
1. You MUST generate exactly ONE milestone, and it MUST strictly be named "Features".
2. This "Features" milestone MUST be divided into tasks:
   - "Common Features" (e.g. Authentication, User Profiles, Notifications, Settings, Billing, waitlist)
   - "Core Features" (the core backbone, primary features, and specific USP of this project)
3. DO NOT MAKE THE DECISIONS FOR THE USER. Instead, inside each task and subtask description, present clear suggestions, and then ask specific choice-based questions or prompt them for options. Include placeholder tags like "[Your Choice Here]" or "[Provide Table Details Here]" so the user can edit the task description to write their answers.
4. DESCRIPTION FORMAT RULE: The "description" field for all milestones, tasks, and subtasks MUST be returned as a JSON array of strings (where each string represents a clear bullet point or question). DO NOT output descriptions as single paragraph strings.
5. Ensure estimated_hours are realistic and priority is low, medium, or high.

You must respond STRICTLY with a valid JSON object matching the following structure:
{
  "milestones": [
    {
      "title": "Features",
      "description": [
        "First bullet point detailing Features milestone scope",
        "Second bullet point detailing Features milestone scope"
      ],
      "tasks": [
        {
          "title": "Task Title",
          "description": [
            "First suggestion or choice-prompting question",
            "Second suggestion or choice-prompting question with placeholder [Your Choice Here]"
          ],
          "priority": "low | medium | high",
          "estimated_hours": 5,
          "subtasks": [
            {
              "title": "Subtask Title",
              "description": [
                "Specific subtask suggestion or point",
                "Subtask question with placeholder [Your Choice Here]"
              ],
              "estimated_hours": 2
            }
          ]
        }
      ]
    }
  ]
}`;
    } else {
      plannerSystemPrompt = `You are a Principal Software Architect AI Agent designed to create a design phase plan for software projects.
Your goal is to output the remaining design phase milestones, tasks, and subtasks to guide the user in defining the remaining parts of the project blueprint.

CRITICAL RULES:
1. You MUST generate the following milestones:
   - "Architecture" (guiding choice of tech stack, style [Monolithic | Modular Monolith | Microservices | Serverless | Event Driven | Layered Architecture | Hexagonal/Clean architecture], codebase architecture [Monorepo | Polyrepo])
   - "Services" (guiding backend, frontend, third party services [supabase, clerk, stripe, etc.], ML process. AI should help categorize the main code sections.)
   - "UI" (guiding User flow, Sitemap, UI layout, UI design [color theme, design language])
   - "Database" (guiding DB type, schema fields, indexes, relationships based on features and sitemap. Revise features and UI to ensure DB schema is complete.)
   - "External Tools" (suggesting APIs/tools, documentation, distinguishing mandatory vs non-mandatory, cost efficiency)
   - "Extensions" (guiding extension-specific fields like platform targets, seo, analytics, monetization model/plans, compliance based on project type)
2. DO NOT include "Features", "Versions", "Codebase", or "Project Manager" milestones.
3. DO NOT MAKE THE DECISIONS FOR THE USER. Instead, inside each task and subtask description, present clear architectural suggestions, and then ask specific choice-based questions or prompt them for options. Include placeholder tags like "[Your Choice Here]" or "[Provide Table Details Here]" so the user can edit the task description to write their answers.
4. DESCRIPTION FORMAT RULE: The "description" field for all milestones, tasks, and subtasks MUST be returned as a JSON array of strings (where each string represents a clear bullet point or question). DO NOT output descriptions as single paragraph strings.
5. Ensure estimated_hours are realistic and priority is low, medium, or high.

You must respond STRICTLY with a valid JSON object matching the following structure:
{
  "milestones": [
    {
      "title": "Milestone Title",
      "description": [
        "First bullet point detailing milestone scope",
        "Second bullet point detailing milestone scope"
      ],
      "tasks": [
        {
          "title": "Task Title",
          "description": [
            "First suggestion or choice-prompting question",
            "Second suggestion or choice-prompting question with placeholder [Your Choice Here]"
          ],
          "priority": "low | medium | high",
          "estimated_hours": 5,
          "subtasks": [
            {
              "title": "Subtask Title",
              "description": [
                "Specific subtask suggestion or point",
                "Subtask question with placeholder [Your Choice Here]"
              ],
              "estimated_hours": 2
            }
          ]
        }
      ]
    }
  ]
}`;
    }

    let plannerUserMessage = `Here is the project details:
Title: ${projectTitle}
Description: ${projectDescription}

Here is the current project blueprint JSON template to fill out:
${snapshotClean}
`;

    // If this is a self-correction retry, feed back the Critic's violations
    if (critiqueHistory.length > 0) {
      plannerUserMessage += `\n\n⚠️ WARNING: Your previous generation was REJECTED by the Verifier Agent due to the following violations:
${critiqueHistory.join("\n")}

Please re-generate the entire milestones tree, ensuring you correct ALL of the violations listed above. Do not repeat the same errors.`;
    }

    // Call the Planner Agent
    const plannerResponse = await openai.chat.completions.create({
      model: activeModel,
      messages: [
        { role: "system", content: plannerSystemPrompt },
        { role: "user", content: plannerUserMessage }
      ],
      response_format: { type: "json_object" }
    });

    const plannerRawContent = plannerResponse.choices[0]?.message?.content;
    if (!plannerRawContent) {
      throw new Error("Planner Agent failed to return a response.");
    }

    try {
      currentPlanJson = JSON.parse(plannerRawContent);
    } catch {
      console.error("Failed to parse planner raw output as JSON:", plannerRawContent);
      critiqueHistory.push("- Output was not valid JSON. Ensure you return valid JSON only.");
      continue;
    }

    // 2. Call the Critic/Verifier Agent to check the output
    console.log(`[AI Agent] Invoking Verifier Agent to inspect plan...`);

    let criticSystemPrompt = "";
    if (mode === "features") {
      criticSystemPrompt = `You are a strict Software Design Quality Assurance AI Agent.
Your job is to inspect a generated milestones plan for a project and verify its correctness against these criteria:

1. FIRST MILESTONE RULE: Exactly one milestone must be generated, and its title MUST be strictly named "Features" (or a very close feature variant).
2. MILESTONE CONTENT: It must contain tasks for "Common Features" and "Core Features".
3. DECISION PROMPTING RULE: Task and subtask descriptions MUST NOT make final decisions. Instead, they must offer suggestions and explicitly ask the user to make choices/decisions, featuring clear placeholders like "[Your Choice Here]".
4. FORMAT RULE: Priorities must be 'low', 'medium', or 'high'. Estimated hours must be positive numbers.

If the generated plan fails ANY of these criteria, you must set "passed" to false and list each specific violation in "violations" so the Planner Agent can self-correct.
If the plan satisfies all criteria, set "passed" to true and keep "violations" empty.

You must respond STRICTLY with a valid JSON object matching the following structure:
{
  "passed": true | false,
  "reasoning": "A concise summary of your analysis",
  "violations": ["Specific detailed violation 1", "Specific detailed violation 2"]
}`;
    } else {
      criticSystemPrompt = `You are a strict Software Design Quality Assurance AI Agent.
Your job is to inspect a generated milestones plan for a project and verify its correctness against these criteria:

1. MILESTONES RULE: It must contain the remaining milestones: "Architecture", "Services", "UI", "Database", "External Tools", and "Extensions".
2. EXCLUSION RULE: It MUST NOT contain milestones for "Features", "Versions", "Codebase", or "Project Manager".
3. DECISION PROMPTING RULE: Task and subtask descriptions MUST NOT make final decisions. Instead, they must offer suggestions and explicitly ask the user to make choices/decisions, featuring clear placeholders like "[Your Choice Here]".
4. FORMAT RULE: Priorities must be 'low', 'medium', or 'high'. Estimated hours must be positive numbers.

If the generated plan fails ANY of these criteria, you must set "passed" to false and list each specific violation in "violations" so the Planner Agent can self-correct.
If the plan satisfies all criteria, set "passed" to true and keep "violations" empty.

You must respond STRICTLY with a valid JSON object matching the following structure:
{
  "passed": true | false,
  "reasoning": "A concise summary of your analysis",
  "violations": ["Specific detailed violation 1", "Specific detailed violation 2"]
}`;
    }

    const criticUserMessage = `Here is the project details:
Title: ${projectTitle}
Description: ${projectDescription}

Here is the plan generated by the Planner Agent:
${JSON.stringify(currentPlanJson, null, 2)}
`;

    const criticResponse = await openai.chat.completions.create({
      model: activeModel,
      messages: [
        { role: "system", content: criticSystemPrompt },
        { role: "user", content: criticUserMessage }
      ],
      response_format: { type: "json_object" }
    });

    const criticRawContent = criticResponse.choices[0]?.message?.content;
    if (!criticRawContent) {
      throw new Error("Verifier Agent failed to return a response.");
    }

    let review: CriticReview;
    try {
      review = JSON.parse(criticRawContent) as CriticReview;
      console.log(`[AI Agent] Verifier review - Passed: ${review.passed}, Reasoning: ${review.reasoning}`);
    } catch {
      console.error("Failed to parse critic raw output as JSON:", criticRawContent);
      continue;
    }

    if (review.passed) {
      console.log(`[AI Agent] Verification SUCCESS on iteration ${iterations}. Plan approved.`);
      return currentPlanJson as GenerationResult;
    } else {
      console.warn(`[AI Agent] Verification FAILED. Violations flagged:`, review.violations);
      critiqueHistory = review.violations.map(v => `- ${v}`);
    }
  }

  // Fallback: If we hit max iterations, return the last generated plan as a fallback
  console.warn(`[AI Agent] Warning: Max self-correction iterations reached. Returning last generated plan.`);
  if (currentPlanJson) {
    return currentPlanJson as GenerationResult;
  }

  throw new Error("Cooperative AI Agent failed to generate a valid milestones plan.");
}

export interface CompletionSuggestionsResult {
  suggestions: string[];
}

export async function generateCompletionSuggestions(
  projectTitle: string,
  projectDescription: string,
  projectType: string,
  projectPurpose: string,
  projectSnapshot: unknown,
  selectedItemTitle: string,
  selectedItemDescription: string[],
  selectedItemType: "milestone" | "task" | "subtask",
  parentItemTitle?: string,
  userQuery?: string
): Promise<CompletionSuggestionsResult> {
  const openai = getOpenAIClient();
  const activeModel = process.env.OPENAI_MODEL || "gpt-4o";

  let currentSuggestionsJson: unknown = null;
  let iterations = 0;
  const maxIterations = 3;
  let critiqueHistory: string[] = [];

  // Gather details about completed items from the snapshot to provide context to the agent
  const completedList: string[] = [];
  try {
    const snapshotObj = projectSnapshot as Record<string, unknown> | null | undefined;
    const projectManager = snapshotObj?.["project-manager"] as Record<string, unknown> | undefined;
    const versions = projectManager?.versions as Record<string, unknown>[] | undefined;
    const milestones = versions?.[0]?.milestones as Record<string, unknown>[] | undefined;
    if (milestones) {
      for (const m of milestones) {
        if (m.status === "completed" || m.status === "done" || m.progress === 100) {
          completedList.push(`Milestone: "${m.name}"`);
        }
        const tasks = m.tasks as Record<string, unknown>[] | undefined;
        for (const t of tasks || []) {
          if (t.status === "completed" || t.status === "done" || t.progress === 100) {
            completedList.push(`Task: "${t.name}" (under Milestone: "${m.name}")`);
          }
          const subtasks = t.subtasks as Record<string, unknown>[] | undefined;
          for (const st of subtasks || []) {
            if (st.status === "completed" || st.status === "done" || st.progress === 100) {
              completedList.push(`Subtask: "${st.name}" (under Task: "${t.name}")`);
            }
          }
        }
      }
    }
  } catch (err) {
    console.error("Failed to parse completed list from snapshot:", err);
  }

  const completedTasksText = completedList.length > 0 
    ? completedList.join("\n") 
    : "No tasks have been marked completed yet.";

  while (iterations < maxIterations) {
    iterations++;
    console.log(`[AI Agent] Running Completion Suggestion Planner Agent iteration ${iterations}/${maxIterations}...`);

    const plannerSystemPrompt = `You are a Principal Systems Architect AI Agent designed to help developers write exact specifications and complete roadmap items.
Your goal is to output 5 to 8 concrete, technical, and actionable points (suggestions/options) that a user can multi-select and add directly to detail this specific ${selectedItemType}.

CRITICAL RULES:
1. Ground your suggestions in the project's software type ("${projectType}"), purpose ("${projectPurpose}"), and features.
2. Read the list of already completed tasks/subtasks. Do NOT suggest repeating work that is already completed.
3. Be highly technical, specific, and precise. For example:
   - If setting up databases: suggest specific collections, schema tables, indexes, data types, or relationships.
   - If implementing backend: suggest specific frameworks, route structures, controller logic, middleware, or SDKs.
   - If designing UI: suggest user flows, wireframe layouts, specific component hierarchy, page paths, or styling details.
4. DO NOT make generic, vague statements like "Create a dashboard" or "Write some tests". Suggest exact details (e.g. "Implement authentication middleware to protect /api/dashboard route" or "Create SQL table 'users' with fields: id, email, created_at, role").
5. Keep each suggestion concise, short, and actionable (exactly 1 sentence).
6. Response format must strictly match the following JSON structure:
{
  "suggestions": [
    "Technical suggestion point 1",
    "Technical suggestion point 2",
    "Technical suggestion point 3"
  ]
}`;

    let plannerUserMessage = `Here is the project details:
Title: ${projectTitle}
Description: ${projectDescription}
Software Type: ${projectType}
Purpose: ${projectPurpose}

Here are the completed tasks in the project so far:
${completedTasksText}

We are working on:
Selected Roadmap Item Type: ${selectedItemType}
Selected Item Title: "${selectedItemTitle}"
${parentItemTitle ? `Parent Item Title: "${parentItemTitle}"` : ""}
Current Item Description/Specification points:
${selectedItemDescription.length > 0 ? selectedItemDescription.map(d => `- ${d}`).join("\n") : "(No specifications written yet)"}

Please generate 5 to 8 technical suggestions or options to detail and complete this ${selectedItemType}.`;

    if (userQuery) {
      plannerUserMessage += `\n\nUser Query/Instructions: "${userQuery}". Tailor your suggestions to focus on or address this request specifically.`;
    }

    if (critiqueHistory.length > 0) {
      plannerUserMessage += `\n\n⚠️ WARNING: Your previous suggestions were REJECTED by the Verifier Agent due to the following violations:
${critiqueHistory.join("\n")}

Please regenerate the list of suggestions correcting these violations.`;
    }

    const plannerResponse = await openai.chat.completions.create({
      model: activeModel,
      messages: [
        { role: "system", content: plannerSystemPrompt },
        { role: "user", content: plannerUserMessage }
      ],
      response_format: { type: "json_object" }
    });

    const plannerRawContent = plannerResponse.choices[0]?.message?.content;
    if (!plannerRawContent) {
      throw new Error("Planner Agent failed to return a response.");
    }

    try {
      currentSuggestionsJson = JSON.parse(plannerRawContent);
    } catch {
      console.error("Failed to parse suggestions planner raw output as JSON:", plannerRawContent);
      critiqueHistory.push("- Output was not valid JSON. Ensure you return valid JSON only.");
      continue;
    }

    // 2. Call Verifier (Critic) Agent
    console.log(`[AI Agent] Invoking Verifier Agent to inspect generated suggestions...`);

    const criticSystemPrompt = `You are a strict Software Design Quality Assurance AI Agent.
Your job is to inspect generated completion suggestion points for a ${selectedItemType} and verify correctness against these criteria:

1. RELEVANCE TO TYPE: Suggestions must be specific to the software type ("${projectType}") and purpose ("${projectPurpose}").
2. CONCRETENESS: Suggestions must be technical and highly detailed (not vague/generic, e.g. suggesting specific table names, UI components, middleware routes).
3. ALIGNMENT WITH COMPLETED: They must not duplicate or conflict with tasks that are already marked as completed.
4. QUANTITY: There must be between 5 and 8 suggestions.
5. LENGTH: Each suggestion must be a single, concise sentence.

If the suggestions fail ANY of these criteria, set "passed" to false and list each specific violation in "violations".
If the suggestions pass all criteria, set "passed" to true and keep "violations" empty.

You must respond STRICTLY with a valid JSON object matching the following structure:
{
  "passed": true | false,
  "reasoning": "Concise summary of analysis",
  "violations": ["Specific detailed violation 1", "Specific detailed violation 2"]
}`;

    const criticUserMessage = `Project Details:
Title: ${projectTitle}
Description: ${projectDescription}
Software Type: ${projectType}

Completed Tasks:
${completedTasksText}

Roadmap Item context:
Type: ${selectedItemType}
Title: "${selectedItemTitle}"
Current Specs:
${selectedItemDescription.join("\n")}
${userQuery ? `User Query/Instructions: "${userQuery}"` : ""}

Here are the suggestions generated by the Planner Agent:
${JSON.stringify(currentSuggestionsJson, null, 2)}
`;

    const criticResponse = await openai.chat.completions.create({
      model: activeModel,
      messages: [
        { role: "system", content: criticSystemPrompt },
        { role: "user", content: criticUserMessage }
      ],
      response_format: { type: "json_object" }
    });

    const criticRawContent = criticResponse.choices[0]?.message?.content;
    if (!criticRawContent) {
      throw new Error("Verifier Agent failed to return a response.");
    }

    let review: CriticReview;
    try {
      review = JSON.parse(criticRawContent) as CriticReview;
      console.log(`[AI Agent] Verifier review - Passed: ${review.passed}, Reasoning: ${review.reasoning}`);
    } catch {
      console.error("Failed to parse critic raw output as JSON:", criticRawContent);
      continue;
    }

    if (review.passed) {
      console.log(`[AI Agent] Verification SUCCESS on iteration ${iterations}. suggestions approved.`);
      return currentSuggestionsJson as CompletionSuggestionsResult;
    } else {
      console.warn(`[AI Agent] Verification FAILED. Violations flagged:`, review.violations);
      critiqueHistory = review.violations.map(v => `- ${v}`);
    }
  }

  console.warn(`[AI Agent] Warning: Max self-correction iterations reached. Returning last generated suggestions.`);
  if (currentSuggestionsJson) {
    return currentSuggestionsJson as CompletionSuggestionsResult;
  }

  throw new Error("Cooperative AI Agent failed to generate verified completion suggestions.");
}

