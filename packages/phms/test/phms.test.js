import test from"node:test";import assert from"node:assert/strict";import{parsePhmsManifest,parsePhmsDocument,parseSafeYaml}from"../src/index.js";
const manifest=`---
phms_version: "0.1"
project:
  id: "sample-inventory"
  name: "Sample Inventory"
  description: "Fixture."
  status: "active"
documents:
  - id: "roadmap"
    type: "roadmap"
    title: "Roadmap"
    path: "docs/ROADMAP.md"
---
# sample
`;
const roadmap=`---
phms_version: "0.1"
type: "roadmap"
title: "Roadmap"
---
```yaml phms:roadmap
phms_version: "0.1"
phases:
  - id: "foundation"
    title: "Foundation"
    status: "in_progress"
```
`;
const milestone=`# Milestones
```yaml phms:milestones
phms_version: "0.1"
milestones:
  - id: "alpha"
    title: "Alpha"
    status: "in_progress"
    exit_criteria:
      - id: "tests"
        description: "Tests pass."
        status: "pending"
```
`;
test("parses and validates the PHMS 0.1 manifest",()=>assert.equal(parsePhmsManifest(manifest).project.id,"sample-inventory"));
test("rejects malformed or invalid manifests",()=>{assert.throws(()=>parsePhmsManifest("# none"));assert.throws(()=>parsePhmsManifest(manifest.replace('status: "active"','status: "unknown"')));});
test("parses frontmatter and roadmap blocks",()=>assert.equal(parsePhmsDocument(roadmap,{type:"roadmap"}).structuredBlocks[0].data.phases[0].status,"in_progress"));
test("parses milestone exit criteria",()=>assert.equal(parsePhmsDocument(milestone).structuredBlocks[0].data.milestones[0].exit_criteria[0].status,"pending"));
test("rejects duplicate keys, anchors, aliases, and tags",()=>{assert.throws(()=>parseSafeYaml("name: one\\nname: two"));assert.throws(()=>parseSafeYaml("x: &a hello\\ny: *a"));assert.throws(()=>parseSafeYaml("x: !!str hi"));});
test("rejects duplicate structured blocks",()=>assert.throws(()=>parsePhmsDocument(roadmap+roadmap)));
test("preserves generic Markdown and warns on type mismatch",()=>{assert.equal(parsePhmsDocument("# notes").frontmatter,null);assert.equal(parsePhmsDocument("---\\ntype: custom\\ntitle: Notes\\n---\\n# notes",{type:"prd"}).warnings[0].code,"DOCUMENT_TYPE_MISMATCH");});
