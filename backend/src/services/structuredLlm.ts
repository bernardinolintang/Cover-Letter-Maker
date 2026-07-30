import type { TypeOf, ZodTypeAny } from "zod";
import { chatCompletion } from "./llm.js";

export class StructuredGenerationError extends Error {
  readonly issues: string[];
  readonly raw: string;

  constructor(message: string, issues: string[], raw: string) {
    super(message);
    this.name = "StructuredGenerationError";
    this.issues = issues;
    this.raw = raw;
  }
}

/**
 * Pull a JSON object out of a model response.
 *
 * Handles the three things models actually do wrong: markdown fences, a leading
 * sentence before the object, and trailing prose after it. Anything else is a
 * genuine failure and should surface rather than be papered over.
 */
export function extractJsonObject(raw: string): string {
  let text = raw.trim();

  // Strip markdown fences (```json ... ``` or ``` ... ```)
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) text = fenced[1].trim();

  const start = text.indexOf("{");
  if (start === -1) return text;

  // Walk the string to find the matching close brace, ignoring braces in strings.
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < text.length; i++) {
    const ch = text[i];

    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === "\\") {
      if (inString) escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;

    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }

  return text.slice(start);
}

export interface StructuredOptions<S extends ZodTypeAny> {
  system: string;
  user: string;
  schema: S;
  temperature?: number;
  maxTokens?: number;
  /** Extra repair attempts after the first failure. Defaults to 1. */
  retries?: number;
  /** Label used in logs so failures are traceable to a pipeline step. */
  label: string;
}

/**
 * Run an AI operation that must return schema-valid JSON.
 *
 * Malformed output is never silently accepted: on a parse or schema failure the
 * model is asked once more with the specific validation errors appended, and if
 * that also fails the caller gets a StructuredGenerationError.
 */
export async function generateStructured<S extends ZodTypeAny>(
  options: StructuredOptions<S>
): Promise<TypeOf<S>> {
  const {
    system,
    user,
    schema,
    temperature = 0.2,
    maxTokens = 4096,
    retries = 1,
    label,
  } = options;

  let currentUser = user;
  let lastIssues: string[] = [];
  let lastRaw = "";

  for (let attempt = 0; attempt <= retries; attempt++) {
    const raw = await chatCompletion(system, currentUser, {
      temperature,
      maxTokens,
      json: true,
    });
    lastRaw = raw;

    let candidate: unknown;
    try {
      candidate = JSON.parse(extractJsonObject(raw));
    } catch (err) {
      lastIssues = [
        `Response was not valid JSON: ${
          err instanceof Error ? err.message : String(err)
        }`,
      ];
      currentUser = buildRepairPrompt(user, lastIssues);
      console.warn(`[${label}] attempt ${attempt + 1}: invalid JSON`);
      continue;
    }

    const result = schema.safeParse(candidate);
    if (result.success) return result.data;

    lastIssues = result.error.issues.map(
      (issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`
    );
    currentUser = buildRepairPrompt(user, lastIssues);
    console.warn(
      `[${label}] attempt ${attempt + 1}: schema validation failed — ${lastIssues
        .slice(0, 5)
        .join("; ")}`
    );
  }

  throw new StructuredGenerationError(
    `${label}: model did not return valid structured output after ${
      retries + 1
    } attempts`,
    lastIssues,
    lastRaw
  );
}

function buildRepairPrompt(originalUser: string, issues: string[]): string {
  return `${originalUser}

Your previous response was rejected by schema validation with these errors:
${issues.map((i) => `- ${i}`).join("\n")}

Return corrected JSON only. Do not include commentary, markdown, or code fences.
Every required field must be present and every array must be a real array.`;
}
