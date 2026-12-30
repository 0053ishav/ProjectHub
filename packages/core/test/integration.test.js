import test from"node:test";import assert from"node:assert/strict";import{discoverProject,normalizeRepository}from"../src/index.js";const repo=normalizeRepository({repositoryId:99,owner:"example",name:"sample",defaultBranch:"main"}),sha="b".repeat(40);const files={"PROJECT_HUB.md":`---
phms_version: "0.1"
project:
  id: "sample-project"
  name: "Sample Project"
  description: "Integration fixture."
  status: "active"
documents:
  - id: "roadmap"
    type: "roadmap"
    title: "Roadmap"
    path: "docs/ROADMAP.md"
  - id: "notes"
    type: "custom"
    title: "Notes"
    path: "docs/NOTES.md"
    required: false
---
# Sample
`,"docs/ROADMAP.md":`---
phms_version: "0.1"
type: "roadmap"
title: "Roadmap"
---
~~~yaml phms:roadmap
phms_version: "0.1"
phases:
  - id: "foundation"
    title: "Foundation"
    status: "completed"
~~~
`};test("runs full PHMS discovery against commit-pinned GitHub adapter contract",async()=>{const reads=[],github={resolveCommit:async()=>sha,readFile:async(_r,p,ref)=>{reads.push({p,ref});if(!(p in files))throw Error("missing");return files[p];}};const s=await discoverProject({repository:repo,branch:"main",github});assert.equal(s.project.id,"sample-project");assert.equal(s.commitSha,sha);assert.equal(s.documents[0].parsed.structuredBlocks[0].data.phases[0].status,"completed");assert.equal(s.documents[1].status,"unavailable");assert.ok(reads.every(x=>x.ref===sha));});
