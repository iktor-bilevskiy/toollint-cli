# toollint-cli

`toollint` reads the JSON schema you hand to a tool-calling model and reports the
places where the model will probably fail: required names that no property
declares, arrays without `items`, empty enums, and objects left open to unknown
keys. It is a single CLI over a small rule set, so the output stays readable in
CI logs.

## Quick start

```sh
node --experimental-strip-types src/cli.ts "tools/*.json"
```

Sample output for a webhook tool with a dangling required field:

```
error required-not-declared tools/webhook.json#0.input_schema.required: "event_id" is required but not declared in properties
warn empty-required tools/webhook.json#0.input_schema.required: object has properties but no required fields
1 file(s), 1 error(s), 1 warning(s)
```

The exit code is 1 when any error is reported, or when warnings exceed the
`--max-warnings` budget. A usage mistake exits with 2.

## Rules

| code | severity | meaning |
| --- | --- | --- |
| `required-not-declared` | error | a name in `required` has no matching property |
| `duplicate-required` | warn | the same name is listed twice in `required` |
| `empty-required` | warn | an object has properties but no required list |
| `array-without-items` | error | `type: array` without an `items` schema |
| `empty-enum` | error | `enum` is present but lists nothing |
| `missing-type` | warn | a schema node has no `type` |
| `open-object` | warn | an object does not set `additionalProperties` |
| `thin-description` | warn | the tool description is missing or very short |

## Options

| flag | default | meaning |
| --- | --- | --- |
| `--json` | off | print one JSON report instead of text lines |
| `--quiet` | off | suppress per-issue lines, keep the exit code |
| `--max-warnings` | unlimited | fail when the warning count passes this number |

## Accepted input shapes

A file may contain a single tool object, an array of tools, or an object with a
`tools` array. Both `input_schema` and `parameters` are read, in that order, so
files written for either naming convention lint without edits.

## How it works

`src/lint.ts` walks each schema recursively with a depth cap of 8. The walk
collects `Issue` records; `src/cli.ts` expands the file patterns, parses JSON,
and prints the issues. Nothing is fetched and no schema is ever rewritten.

## Tests

```sh
node --experimental-strip-types --test tests/
```

The suite covers each rule with a small webhook-shaped fixture and checks the
severity counts returned by `summarize`.

## Limitations

Only the subset of JSON Schema that tool callers actually use is checked. There
is no `$ref` resolution, no `oneOf`/`anyOf` coverage, and no type checking of
default values.

## License

MIT. See `LICENSE`.
