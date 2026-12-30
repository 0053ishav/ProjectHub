---
phms_version: "0.1"
project:
  id: "project-hub"
  name: "Project Hub"
  description: "A centralized dashboard for exploring and managing PHMS-compatible projects."
  status: "active"
  repository: "https://github.com/0053ishav/project-hub"
  default_branch: "main"
  owner: "0053ishav"
  tags:
    - "project-management"
    - "documentation"
    - "phms"
documents:
  - id: "overview"
    type: "custom"
    title: "Project Hub Overview"
    path: "README.md"
    section: "Overview"
    required: true
  - id: "prd"
    type: "prd"
    title: "Project Hub Product Requirements"
    path: "docs/PRD.md"
    section: "Product"
    required: true
  - id: "architecture"
    type: "architecture"
    title: "Project Hub Architecture"
    path: "docs/ARCHITECTURE.md"
    section: "Engineering"
    required: true
  - id: "development"
    type: "custom"
    title: "Development Guide"
    path: "docs/DEVELOPMENT.md"
    section: "Engineering"
    required: true
---

# Project Hub

This repository uses PHMS 0.1 as its mandatory documentation contract. The manifest above is the authoritative registry for the documents consumed by Project Hub and other PHMS-compatible tools.
