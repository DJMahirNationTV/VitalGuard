import { validateSchema, type SchemaObject } from "@power-seo/schema";

type Severity = "error" | "warning";

export interface SchemaResult {
  blocks: number;
  types: string[];
  typeCount: number;
  issues: { severity: Severity; message: string }[];
  issueCount: number;
}

const maxIssues = 30;
const maxTypes = 20;
const maxQuestions = 100;

export function checkSchema(scripts: string[]): SchemaResult {
  const types = new Set<string>();
  const issues: SchemaResult["issues"] = [];
  let issueCount = 0;

  function addIssue(severity: Severity, message: string) {
    issueCount++;
    if (issues.length < maxIssues) issues.push({ severity, message });
  }

  for (const [index, script] of scripts.entries()) {
    const block = `Block ${index + 1}`;
    let data: unknown;
    try {
      data = JSON.parse(script);
    } catch {
      addIssue("error", `${block} has invalid JSON.`);
      continue;
    }

    const nodes = [data];
    while (nodes.length) {
      const node = nodes.pop();
      if (node == null) continue;
      if (Array.isArray(node)) {
        for (const item of node) nodes.push(item);
        continue;
      }
      if (!node || typeof node !== "object") {
        addIssue("error", `${block} should contain a JSON object or a list of objects.`);
        continue;
      }

      const fields = node as Record<string, unknown>;
      if (fields["@graph"] !== undefined) nodes.push(fields["@graph"]);

      const names = [fields["@type"]].flat().filter((name): name is string => typeof name === "string")
        .map((name) => name.trim().replace(/^https?:\/\/schema\.org\//i, ""));
      const schema: Record<string, unknown> = { ...fields };
      for (const name of new Set(names)) {
        if (!name) continue;

        types.add(name);
        const label = `${block}, ${name.slice(0, 100)}`;
        schema["@type"] = name;
        if (name === "FAQPage" && Array.isArray(fields.mainEntity) && fields.mainEntity.length > maxQuestions) {
          // Limit the list before the validator checks each question.
          schema.mainEntity = fields.mainEntity.slice(0, maxQuestions);
          addIssue("warning", `Checked the first ${maxQuestions} questions in ${label}.`);
        }

        try {
          // The validator checks partial markup, but its type expects a complete object.
          const result = validateSchema(schema as unknown as SchemaObject);
          for (const issue of result.issues) {
            addIssue(issue.severity, `${issue.message} (${label})`);
          }
        } catch {
          addIssue("error", `${label} has a field in the wrong format.`);
        }
      }
    }
  }

  return {
    blocks: scripts.length,
    types: Array.from(types).slice(0, maxTypes).map((name) => name.slice(0, 100)),
    typeCount: types.size,
    issues,
    issueCount,
  };
}
