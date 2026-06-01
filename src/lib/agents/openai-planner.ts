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
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  projectSnapshot: any
): Promise<GenerationResult> {
  const openai = getOpenAIClient();
  const activeModel = process.env.OPENAI_MODEL || "gpt-4o";

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let currentPlanJson: any = null;
  let iterations = 0;
  const maxIterations = 3;
  let critiqueHistory: string[] = [];

  const snapshotClean = JSON.stringify(projectSnapshot, null, 2);

  // LOOP: Run generation and verification iteratively
  while (iterations < maxIterations) {
    iterations++;
    console.log(`[AI Agent] Running Planner Agent iteration ${iterations}/${maxIterations}...`);

    // 1. Build prompt for the Planner Agent
    const plannerSystemPrompt = `You are a Principal Software Architect AI Agent designed to create a design phase plan for software projects.
Your goal is to output a detailed milestones, tasks, and subtasks structure that guides the user in gathering and making decisions to fully populate the project blueprint snapshot.

CRITICAL RULES:
1. The VERY FIRST milestone in your list MUST strictly be named "Features".
2. This "Features" milestone MUST be divided into:
   - "Common Features" (e.g. Authentication, User Profiles, Notifications, Settings, Billing, waitlist)
   - "Core Features" (the core backbone, primary features, and specific USP of this project)
3. Subsequent milestones must focus on helping the user design the other parts of the project-blueprint JSON:
   - Architecture & Codebases (Clean architecture style, language choices, monorepo/polyrepo setup)
   - Database Design & Models (Postgres vs MongoDB vs Redis, table/collection schema, relationships)
   - User Interface & Sitemap (Pages, layouts, heroes, navbar, footer, responsive styling)
   - External APIs & Integrations (APIs, tools, API keys, documentation link)
   - Environments & Domains (Domains, development, testing, staging setups)
4. DO NOT MAKE THE DECISIONS FOR THE USER. Instead, inside each task and subtask description, present clear architectural suggestions, and then ask specific choice-based questions or prompt them for options. Include placeholder tags like "[Your Choice Here]" or "[Provide Table Details Here]" so the user can edit the task description to write their answers.
5. DESCRIPTION FORMAT RULE: The "description" field for all milestones, tasks, and subtasks MUST be returned as a JSON array of strings (where each string represents a clear bullet point or question). DO NOT output descriptions as single paragraph strings.

Ensure estimated_hours are realistic and priority is low, medium, or high.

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

    const criticSystemPrompt = `You are a strict Software Design Quality Assurance AI Agent.
Your job is to inspect a generated milestones plan for a project and verify its correctness against four strict criteria:

1. FIRST MILESTONE RULE: The very first milestone MUST be strictly named "Features" (or a very close feature variant) and contain tasks for "Common Features" and "Core Features".
2. ARCHITECTURAL SCOPE RULE: Subsequent tasks must focus on mapping out the blueprint fields: Architecture & Codebase, Database Design, User Interface Sitemap, External Tools, and Environments.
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
