export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

export interface SchemaNode {
  type?: string;
  description?: string;
  properties?: Record<string, SchemaNode>;
  required?: string[];
  items?: SchemaNode;
  enum?: JsonValue[];
  additionalProperties?: boolean | SchemaNode;
}

export interface ToolSpec {
  name?: string;
  description?: string;
  input_schema?: SchemaNode;
  parameters?: SchemaNode;
}

export interface Issue {
  severity: "error" | "warn";
  code: string;
  path: string;
  message: string;
}

export interface Counts {
  errors: number;
  warnings: number;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
