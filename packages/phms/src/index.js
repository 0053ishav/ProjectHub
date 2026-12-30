import { isAlias, parseDocument } from "yaml";
import manifestSchema from "../schemas/project-hub.schema.json" with { type: "json" };
import frontmatterSchema from "../schemas/document-frontmatter.schema.json" with { type: "json" };
import roadmapSchema from "../schemas/roadmap-block.schema.json" with { type: "json" };
import milestonesSchema from "../schemas/milestones-block.schema.json" with { type: "json" };

export const PHMS_CONTRACT_VERSION = "0.1.0";

const MAX_MARKDOWN_BYTES = 2 * 1024 * 1024;
const MAX_YAML_BYTES = 512 * 1024;
const MAX_YAML_DEPTH = 50;

export class PhmsParseError extends Error {
  constructor(message, details = []) {
    super(message);
    this.name = "PhmsParseError";
    this.code = "PHMS_PARSE_ERROR";
    this.details = details;
  }
}

function matchesType(value, type) {
  if (type === "object") return value !== null && typeof value === "object" && !Array.isArray(value);
  if (type === "array") return Array.isArray(value);
  if (type === "integer") return Number.isInteger(value);
  if (type === "number") return typeof value === "number" && Number.isFinite(value);
  return typeof value === type;
}

function isIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export function validateAgainstPhmsSchema(value, schema, label = "PHMS data") {
  const errors = [];

  function visit(current, rule, path) {
    if (rule.type && !matchesType(current, rule.type)) {
      errors.push(path + ": expected " + rule.type);
      return;
    }

    if (rule.enum && !rule.enum.includes(current)) errors.push(path + ": value is not allowed");
    if (rule.pattern && typeof current === "string" && !new RegExp(rule.pattern).test(current)) {
      errors.push(path + ": invalid format");
    }
    if (rule.minLength !== undefined && typeof current === "string" && current.length < rule.minLength) {
      errors.push(path + ": too short");
    }
    if (rule.format === "date" && typeof current === "string" && !isIsoDate(current)) {
      errors.push(path + ": invalid ISO date");
    }
    if (rule.format === "uri" && typeof current === "string") {
      try {
        if (!["http:", "https:"].includes(new URL(current).protocol)) throw new Error("Invalid protocol");
      } catch {
        errors.push(path + ": invalid URI");
      }
    }

    if (rule.required && current && typeof current === "object" && !Array.isArray(current)) {
      for (const key of rule.required) {
        if (!(key in current)) errors.push(path + "." + key + ": required");
      }
    }

    if (rule.type === "object" && current && typeof current === "object" && !Array.isArray(current)) {
      const properties = rule.properties ?? {};
      if (rule.additionalProperties === false) {
        for (const key of Object.keys(current)) {
          if (!(key in properties)) errors.push(path + "." + key + ": unknown property");
        }
      }
      for (const [key, childSchema] of Object.entries(properties)) {
        if (key in current) visit(current[key], childSchema, path + "." + key);
      }
    }

    if (rule.type === "array" && Array.isArray(current)) {
      if (rule.uniqueItems && new Set(current.map((item) => JSON.stringify(item))).size !== current.length) {
        errors.push(path + ": duplicate items");
      }
      if (rule.items) {
        current.forEach((item, index) => visit(item, rule.items, path + "[" + index + "]"));
      }
    }
  }

  visit(value, schema, label);
  return { valid: errors.length === 0, errors };
}

function assertValid(result, label) {
  if (!result.valid) {
    const error = new PhmsParseError(label + " failed PHMS schema validation.", result.errors);
    error.code = "PHMS_VALIDATION_FAILED";
    throw error;
  }
}

function inspectYamlNode(node, depth = 0) {
  if (!node) return;
  if (depth > MAX_YAML_DEPTH) throw new PhmsParseError("YAML nesting exceeds 50 levels.");
  if (isAlias(node)) throw new PhmsParseError("YAML aliases are prohibited.");
  if (node.anchor) throw new PhmsParseError("YAML anchors are prohibited.");
  if (node.tag) throw new PhmsParseError("Explicit YAML tags are prohibited.");

  for (const item of node.items ?? []) {
    if (item && "key" in item && "value" in item) {
      inspectYamlNode(item.key, depth + 1);
      inspectYamlNode(item.value, depth + 1);
    } else {
      inspectYamlNode(item, depth + 1);
    }
  }
}

export function parseSafeYaml(source, label = "YAML") {
  if (typeof source !== "string") throw new TypeError("YAML must be text.");
  if (new TextEncoder().encode(source).byteLength > MAX_YAML_BYTES) {
    throw new PhmsParseError(label + " exceeds the 512 KiB limit.");
  }

  const document = parseDocument(source, {
    version: "1.2",
    schema: "core",
    strict: true,
    uniqueKeys: true,
    prettyErrors: false,
  });

  if (document.errors.length) {
    throw new PhmsParseError(label + ": " + document.errors[0].message, document.errors.map((error) => error.message));
  }
  if (document.warnings.length) {
    throw new PhmsParseError(label + ": " + document.warnings[0].message, document.warnings.map((warning) => warning.message));
  }

  inspectYamlNode(document.contents);
  const value = document.toJS({ mapAsMap: false, maxAliasCount: 0 });
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new PhmsParseError(label + " must be a YAML mapping.");
  }
  return value;
}

export function extractFrontmatter(markdown, label = "Markdown") {
  if (typeof markdown !== "string") throw new TypeError("Markdown must be text.");
  if (new TextEncoder().encode(markdown).byteLength > MAX_MARKDOWN_BYTES) {
    throw new PhmsParseError(label + " exceeds the 2 MiB limit.");
  }

  if (!markdown.startsWith("---\n") && !markdown.startsWith("---\r\n")) {
    return { data: null, body: markdown };
  }

  const lines = markdown.split(/\r?\n/);
  const closingIndex = lines.findIndex((line, index) => index > 0 && line === "---");
  if (closingIndex < 0) throw new PhmsParseError(label + " frontmatter is unterminated.");

  const yamlSource = lines.slice(1, closingIndex).join("\n");
  if (!yamlSource.trim()) throw new PhmsParseError("Frontmatter cannot be empty.");

  return {
    data: parseSafeYaml(yamlSource, label + " frontmatter"),
    body: lines.slice(closingIndex + 1).join("\n"),
  };
}

export function parsePhmsManifest(markdown) {
  const parsed = extractFrontmatter(markdown, "PROJECT_HUB.md");
  if (!parsed.data) throw new PhmsParseError("PROJECT_HUB.md must begin with YAML frontmatter.");
  assertValid(validateAgainstPhmsSchema(parsed.data, manifestSchema, "manifest"), "Manifest");
  return parsed.data;
}

function extractStructuredBlocks(body) {
  const tick = String.fromCharCode(96);
  const openingPattern = new RegExp("^ {0,3}(" + tick + "{3,}|~{3,})(.*)$");
  const lines = body.split(/\r?\n/);
  const blocks = [];

  for (let index = 0; index < lines.length; index += 1) {
    const opening = lines[index].match(openingPattern);
    if (!opening) continue;

    const fence = opening[1];
    const info = opening[2].trim();
    const closingPattern = new RegExp("^ {0,3}" + fence[0] + "{" + fence.length + ",}\\s*$");
    let closingIndex = -1;

    for (let candidate = index + 1; candidate < lines.length; candidate += 1) {
      if (closingPattern.test(lines[candidate])) {
        closingIndex = candidate;
        break;
      }
    }

    if (closingIndex < 0) {
      if (info === "yaml phms:roadmap" || info === "yaml phms:milestones") {
        throw new PhmsParseError("Unclosed " + info + " block.");
      }
      continue;
    }

    if (info === "yaml phms:roadmap" || info === "yaml phms:milestones") {
      blocks.push({
        type: info.slice("yaml phms:".length),
        source: lines.slice(index + 1, closingIndex).join("\n"),
      });
    }
    index = closingIndex;
  }

  return blocks;
}

function assertUniqueIds(items, label) {
  const ids = new Set();
  for (const item of items ?? []) {
    if (ids.has(item.id)) throw new PhmsParseError(label + " contains duplicate ID " + item.id + ".");
    ids.add(item.id);
  }
}

export function parsePhmsDocument(markdown, descriptor = {}) {
  const parsed = extractFrontmatter(markdown, descriptor.path ?? "document");
  const frontmatter = parsed.data;

  if (frontmatter) {
    assertValid(validateAgainstPhmsSchema(frontmatter, frontmatterSchema, "frontmatter"), "Document frontmatter");
  }

  const structuredBlocks = [];
  const seenTypes = new Set();

  for (const block of extractStructuredBlocks(parsed.body)) {
    if (seenTypes.has(block.type)) throw new PhmsParseError("Duplicate phms:" + block.type + " blocks.");
    seenTypes.add(block.type);

    const value = parseSafeYaml(block.source, "phms:" + block.type);
    const schema = block.type === "roadmap" ? roadmapSchema : milestonesSchema;
    assertValid(validateAgainstPhmsSchema(value, schema, block.type), block.type);

    if (block.type === "roadmap") {
      assertUniqueIds(value.phases, "Roadmap phases");
    } else {
      assertUniqueIds(value.milestones, "Milestones");
      for (const milestone of value.milestones) {
        assertUniqueIds(milestone.exit_criteria, "Exit criteria");
      }
    }

    structuredBlocks.push(Object.freeze({ type: block.type, data: value }));
  }

  const warnings = [];
  if (frontmatter?.type && descriptor.type && frontmatter.type !== descriptor.type) {
    warnings.push({
      code: "DOCUMENT_TYPE_MISMATCH",
      message: "Frontmatter type differs from manifest type.",
    });
  }

  return Object.freeze({
    frontmatter: frontmatter ? Object.freeze(frontmatter) : null,
    body: parsed.body,
    structuredBlocks: Object.freeze(structuredBlocks),
    warnings: Object.freeze(warnings),
  });
}
