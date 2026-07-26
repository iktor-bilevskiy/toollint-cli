import type { Counts, Issue, JsonValue, SchemaNode, ToolSpec } from "./schema.ts";
import { isRecord } from "./schema.ts";

const NAME_PATTERN = /^[a-z][a-z0-9_]{1,63}$/;
const MAX_DEPTH = 8;

export function collectTools(input: JsonValue): ToolSpec[] {
  if (Array.isArray(input)) {
    return input.filter(isRecord) as unknown as ToolSpec[];
  }
  if (isRecord(input)) {
    if (Array.isArray(input.tools)) {
      return input.tools.filter(isRecord) as unknown as ToolSpec[];
    }
    if (typeof input.name === "string") {
      return [input as unknown as ToolSpec];
    }
  }
  return [];
}

export function lintTool(tool: ToolSpec, path: string): Issue[] {
  const issues: Issue[] = [];
  const name = tool.name;
  if (typeof name !== "string" || name.trim() === "") {
    issues.push({ severity: "error", code: "missing-name", path, message: "tool has no name" });
  } else if (!NAME_PATTERN.test(name)) {
    issues.push({
      severity: "warn",
      code: "name-shape",
      path: `${path}.name`,
      message: `"${name}" should be lowercase snake_case and start with a letter`,
    });
  }
  if (typeof tool.description !== "string" || tool.description.trim().length < 12) {
    issues.push({
      severity: "warn",
      code: "thin-description",
      path: `${path}.description`,
      message: "description is missing or too short for a model to pick the tool",
    });
  }
  const schema = tool.input_schema ?? tool.parameters;
  if (schema === undefined) {
    issues.push({
      severity: "error",
      code: "missing-schema",
      path,
      message: "tool has no input_schema or parameters block",
    });
    return issues;
  }
  if (!isRecord(schema)) {
    issues.push({
      severity: "error",
      code: "bad-schema",
      path: `${path}.input_schema`,
      message: "schema must be an object",
    });
    return issues;
  }
  issues.push(...lintSchema(schema as SchemaNode, `${path}.input_schema`, 0));
  return issues;
}

export function lintSchema(node: SchemaNode, path: string, depth: number): Issue[] {
  const issues: Issue[] = [];
  if (depth > MAX_DEPTH) {
    issues.push({
      severity: "warn",
      code: "too-deep",
      path,
      message: `nesting is deeper than ${MAX_DEPTH} levels`,
    });
    return issues;
  }
  if (node.type === undefined) {
    issues.push({ severity: "warn", code: "missing-type", path, message: "schema node has no type" });
  }
  const properties = node.properties ?? {};
  const required = node.required;
  if (required !== undefined && !Array.isArray(required)) {
    issues.push({
      severity: "error",
      code: "bad-required",
      path: `${path}.required`,
      message: "required must be an array of property names",
    });
    return issues;
  }
  const seen = new Set<string>();
  for (const key of required ?? []) {
    if (typeof key !== "string") {
      issues.push({
        severity: "error",
        code: "bad-required",
        path: `${path}.required`,
        message: "required entries must be strings",
      });
      continue;
    }
    if (seen.has(key)) {
      issues.push({
        severity: "warn",
        code: "duplicate-required",
        path: `${path}.required`,
        message: `"${key}" is listed twice`,
      });
    }
    seen.add(key);
    if (!(key in properties)) {
      issues.push({
        severity: "error",
        code: "required-not-declared",
        path: `${path}.required`,
        message: `"${key}" is required but not declared in properties`,
      });
    }
  }
  if ((required ?? []).length === 0 && Object.keys(properties).length > 0) {
    issues.push({
      severity: "warn",
      code: "empty-required",
      path: `${path}.required`,
      message: "object has properties but no required fields",
    });
  }
  for (const [key, raw] of Object.entries(properties)) {
    const childPath = `${path}.properties.${key}`;
    if (!isRecord(raw)) {
      issues.push({
        severity: "error",
        code: "bad-property",
        path: childPath,
        message: "property schema must be an object",
      });
      continue;
    }
    const child = raw as SchemaNode;
    if (child.enum !== undefined && (!Array.isArray(child.enum) || child.enum.length === 0)) {
      issues.push({
        severity: "error",
        code: "empty-enum",
        path: `${childPath}.enum`,
        message: "enum must list at least one value",
      });
    }
    if (child.type === "array" && child.items === undefined) {
      issues.push({
        severity: "error",
        code: "array-without-items",
        path: childPath,
        message: "array property needs an items schema",
      });
    }
    issues.push(...lintSchema(child, childPath, depth + 1));
  }
  if (node.type === "object" && node.additionalProperties === undefined) {
    issues.push({
      severity: "warn",
      code: "open-object",
      path,
      message: "object accepts unknown keys; set additionalProperties to false",
    });
  }
  return issues;
}

export function lintDocument(input: JsonValue, source = "<inline>"): Issue[] {
  const tools = collectTools(input);
  if (tools.length === 0) {
    return [{ severity: "error", code: "no-tools", path: source, message: "no tool definitions found" }];
  }
  const issues: Issue[] = [];
  tools.forEach((tool, index) => {
    issues.push(...lintTool(tool, `${source}#${index}`));
  });
  return issues;
}

export function summarize(issues: Issue[]): Counts {
  let errors = 0;
  let warnings = 0;
  for (const issue of issues) {
    if (issue.severity === "error") errors += 1;
    else warnings += 1;
  }
  return { errors, warnings };
}

export function formatIssue(issue: Issue): string {
  return `${issue.severity} ${issue.code} ${issue.path}: ${issue.message}`;
}
