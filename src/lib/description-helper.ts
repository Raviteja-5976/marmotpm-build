/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Utility to parse, display, and format task descriptions stored in JSONB.
 */

export interface DescriptionJson {
  [key: string]: string[];
}

/**
 * Robustly parses description (JSONB or string) into an array of string points.
 */
export function parseDescription(descriptionVal: any, taskId?: string): string[] {
  if (!descriptionVal) {
    return [];
  }

  // 1. If it's already an array of strings
  if (Array.isArray(descriptionVal)) {
    return descriptionVal;
  }

  // 2. If it's a JSON object
  if (typeof descriptionVal === "object") {
    // Check specific task ID
    if (taskId && Array.isArray(descriptionVal[taskId])) {
      return descriptionVal[taskId];
    }
    // Check literal "taskid"
    if (Array.isArray(descriptionVal.taskid)) {
      return descriptionVal.taskid;
    }
    // Check any other key that has an array of strings
    for (const key of Object.keys(descriptionVal)) {
      if (Array.isArray(descriptionVal[key])) {
        return descriptionVal[key];
      }
    }
  }

  // 3. If it's a string, try parsing as JSON first
  if (typeof descriptionVal === "string" && descriptionVal.trim() !== "") {
    const trimmed = descriptionVal.trim();
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        return parseDescription(parsed, taskId);
      } catch {
        // Fall back to splitting string lines if parsing fails
      }
    }

    // Split plaintext by newline and return clean lines
    return trimmed
      .split("\n")
      .map(line => {
        // Strip bullet prefixes like "- ", "* ", "1. ", "• ", etc. if present
        return line.replace(/^[\s\-\*\•\d\.\)]+/, "").trim();
      })
      .filter(line => line.length > 0);
  }

  return [];
}

/**
 * Converts any description representation back to clean plain newline-separated text for form textareas.
 */
export function formatDescriptionToText(descriptionVal: any, taskId?: string): string {
  const points = parseDescription(descriptionVal, taskId);
  return points.join("\n");
}

/**
 * Creates standard JSON structure stored in the database: { "taskid": [point1, point2] }
 */
export function createDescriptionJson(text: string, taskId?: string): DescriptionJson {
  if (!text) {
    return { [taskId || "taskid"]: [] };
  }

  const points = text
    .split("\n")
    .map(line => line.trim())
    .map(line => {
      // Strip bullets and whitespace
      return line.replace(/^[\s\-\*\•\d\.\)]+/, "").trim();
    })
    .filter(line => line.length > 0);

  const key = taskId || "taskid";
  return {
    [key]: points
  };
}
