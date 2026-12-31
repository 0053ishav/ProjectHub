import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parsePhmsManifest, parsePhmsDocument, parseSafeYaml, PHMS_CONTRACT_VERSION } from "../src/index.js";

const fixture = (path) => readFileSync(new URL("./fixtures/sample-project/" + path, import.meta.url), "utf8");
const manifest = [
  "---", 'phms_version: "0.1"', "project:", '  id: "sample-inventory"', '  name: "Sample Inventory"',
  '  description: "Fixture."', '  status: "active"', "documents:", "  - id: roadmap",
  "    type: roadmap", '    title: "Roadmap"', "    path: docs/ROADMAP.md", "---", "# Sample",
].join("\n");
const roadmap = [
  "---", 'phms_version: "0.1"', 'type: "roadmap"', 'title: "Roadmap"', "---",
  "~~~yaml phms:roadmap", 'phms_version: "0.1"', "phases:", "  - id: foundation",
  '    title: "Foundation"', "    status: in_progress", "~~~",
].join("\n");

test("pins the parser to PHMS 0.1.0", () => assert.equal(PHMS_CONTRACT_VERSION, "0.1.0"));
test("parses PHMS manifest frontmatter", () => assert.equal(parsePhmsManifest(manifest).project.id, "sample-inventory"));
test("rejects missing frontmatter and invalid manifest status", () => {
  assert.throws(() => parsePhmsManifest("# no manifest"));
  assert.throws(() => parsePhmsManifest(manifest.replace('status: "active"', 'status: "unknown"')));
});
test("parses typed frontmatter and roadmap blocks", () => {
  assert.equal(parsePhmsDocument(roadmap, { type: "roadmap" }).structuredBlocks[0].data.phases[0].status, "in_progress");
});
test("rejects duplicate YAML keys, aliases, and explicit tags", () => {
  assert.throws(() => parseSafeYaml("name: one\nname: two"));
  assert.throws(() => parseSafeYaml("base: &base value\ncopy: *base"));
  assert.throws(() => parseSafeYaml("value: !!str text"));
});
test("rejects duplicate structured blocks", () => assert.throws(() => parsePhmsDocument(roadmap + "\n" + roadmap)));
test("conforms to the published PHMS v0.1.0 sample-project manifest and documents", () => {
  const parsedManifest = parsePhmsManifest(fixture("PROJECT_HUB.md"));
  assert.equal(parsedManifest.project.id, "sample-inventory");
  assert.equal(parsedManifest.documents.length, 4);
  const prd = parsePhmsDocument(fixture("docs/PRD.md"), { type: "prd" });
  const parsedRoadmap = parsePhmsDocument(fixture("docs/ROADMAP.md"), { type: "roadmap" });
  const parsedMilestones = parsePhmsDocument(fixture("docs/MILESTONES.md"), { type: "milestones" });
  assert.equal(prd.frontmatter.type, "prd");
  assert.equal(parsedRoadmap.structuredBlocks[0].data.phases.length, 2);
  assert.equal(parsedMilestones.structuredBlocks[0].data.milestones[0].exit_criteria.length, 2);
});
