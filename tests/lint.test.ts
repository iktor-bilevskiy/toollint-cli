import assert from "node:assert/strict";
import test from "node:test";
import { collectTools, lintDocument, lintTool, summarize } from "../src/lint.ts";
import type { JsonValue } from "../src/schema.ts";

const webhookTool: JsonValue = {
  name: "send_webhook",
  description: "Deliver a webhook payload to a subscriber endpoint.",
  input_schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      url: { type: "string" },
      attempts: { type: "integer" },
    },
    required: ["url", "event_id"],
  },
};

test("collects a single tool object", () => {
  const tools = collectTools(webhookTool);
  assert.equal(tools.length, 1);
  assert.equal(tools[0].name, "send_webhook");
});

test("collects tools from a tools array", () => {
  const tools = collectTools({ tools: [webhookTool] } as JsonValue);
  assert.equal(tools.length, 1);
});

test("flags a required name that no property declares", () => {
  const issues = lintTool(webhookTool as never, "tools/webhook.json#0");
  const codes = issues.map((issue) => issue.code);
  assert.ok(codes.includes("required-not-declared"));
  const issue = issues.find((entry) => entry.code === "required-not-declared");
  assert.match(issue?.message ?? "", /event_id/);
});

test("warns once for a duplicate required name", () => {
  const issues = lintTool(
    {
      name: "send_webhook",
      description: "Deliver a webhook payload to a subscriber endpoint.",
      input_schema: {
        type: "object",
        additionalProperties: false,
        properties: { event_id: { type: "string" } },
        required: ["event_id", "event_id"],
      },
    },
    "inline#0",
  );
  const duplicates = issues.filter((issue) => issue.code === "duplicate-required");
  assert.equal(duplicates.length, 1);
  assert.equal(issues.filter((issue) => issue.code === "required-not-declared").length, 0);
});

test("warns when an object has properties but no required list", () => {
  const issues = lintTool(
    {
      name: "fetch_page",
      description: "Fetch a page and return its body as text.",
      input_schema: { type: "object", additionalProperties: false, properties: { url: { type: "string" } } },
    },
    "inline#0",
  );
  assert.ok(issues.some((issue) => issue.code === "empty-required"));
});

test("rejects an array property without items", () => {
  const issues = lintTool(
    {
      name: "batch_send",
      description: "Send several webhook payloads in one call.",
      input_schema: {
        type: "object",
        additionalProperties: false,
        properties: { payloads: { type: "array" } },
        required: ["payloads"],
      },
    },
    "inline#0",
  );
  assert.ok(issues.some((issue) => issue.code === "array-without-items"));
});

test("rejects an empty enum", () => {
  const issues = lintTool(
    {
      name: "retry_send",
      description: "Retry a failed webhook delivery right away.",
      input_schema: {
        type: "object",
        additionalProperties: false,
        properties: { mode: { type: "string", enum: [] } },
        required: ["mode"],
      },
    },
    "inline#0",
  );
  assert.ok(issues.some((issue) => issue.code === "empty-enum"));
});

test("warns about a tool without a description", () => {
  const issues = lintTool({ name: "ping_sink" }, "inline#0");
  const codes = issues.map((issue) => issue.code);
  assert.ok(codes.includes("thin-description"));
  assert.ok(codes.includes("missing-schema"));
});

test("reports a document with no tools", () => {
  const issues = lintDocument({ ok: true } as JsonValue, "empty.json");
  assert.equal(issues.length, 1);
  assert.equal(issues[0].code, "no-tools");
});

test("summarize counts severities", () => {
  const counts = summarize([
    { severity: "error", code: "a", path: "x", message: "m" },
    { severity: "warn", code: "b", path: "y", message: "n" },
    { severity: "warn", code: "c", path: "z", message: "o" },
  ]);
  assert.deepEqual(counts, { errors: 1, warnings: 2 });
});
