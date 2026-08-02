import { readFileSync, readdirSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { formatIssue, lintDocument, summarize } from "./lint.ts";
import type { Issue, JsonValue } from "./schema.ts";

interface Options {
  targets: string[];
  json: boolean;
  quiet: boolean;
  maxWarnings: number;
}

function parseArgs(argv: string[]): Options {
  const options: Options = { targets: [], json: false, quiet: false, maxWarnings: Number.POSITIVE_INFINITY };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--json") {
      options.json = true;
    } else if (arg === "--quiet") {
      options.quiet = true;
    } else if (arg === "--max-warnings") {
      const raw = argv[i + 1];
      const parsed = Number(raw);
      if (raw === undefined || Number.isNaN(parsed)) {
        throw new Error("--max-warnings needs a number");
      }
      options.maxWarnings = parsed;
      i += 1;
    } else if (arg.startsWith("-")) {
      throw new Error(`unknown flag ${arg}`);
    } else {
      options.targets.push(arg);
    }
  }
  return options;
}

function expand(pattern: string): string[] {
  if (!pattern.includes("*")) return [pattern];
  const dir = dirname(pattern) || ".";
  const mask = basename(pattern)
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*");
  const matcher = new RegExp(`^${mask}$`);
  let entries: string[] = [];
  try {
    entries = readdirSync(dir);
  } catch {
    return [];
  }
  return entries
    .filter((name) => matcher.test(name))
    .sort()
    .map((name) => join(dir, name));
}

function main(argv: string[]): number {
  let options: Options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    console.error(`toollint: ${(error as Error).message}`);
    return 2;
  }
  if (options.targets.length === 0) {
    console.error("toollint: pass one or more JSON paths, for example tools/*.json");
    return 2;
  }
  const files = options.targets.flatMap(expand);
  if (files.length === 0) {
    console.error("toollint: no files matched the given patterns");
    return 2;
  }
  const issues: Issue[] = [];
  for (const file of files) {
    let parsed: JsonValue;
    try {
      parsed = JSON.parse(readFileSync(file, "utf8")) as JsonValue;
    } catch (error) {
      issues.push({ severity: "error", code: "bad-json", path: file, message: (error as Error).message });
      continue;
    }
    issues.push(...lintDocument(parsed, file));
  }
  const counts = summarize(issues);
  if (options.json) {
    console.log(JSON.stringify({ files: files.length, issues, ...counts }, null, 2));
  } else if (!options.quiet) {
    for (const issue of issues) console.log(formatIssue(issue));
    console.log(`${files.length} file(s), ${counts.errors} error(s), ${counts.warnings} warning(s)`);
  }
  if (counts.errors > 0) return 1;
  if (counts.warnings > options.maxWarnings) return 1;
  return 0;
}

process.exitCode = main(process.argv.slice(2));
