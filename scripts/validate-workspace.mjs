import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const errors = [];

async function readJson(path) {
  try {
    return JSON.parse(await readFile(join(root, path), "utf8"));
  } catch (error) {
    errors.push(`${path}: ${error.message}`);
    return null;
  }
}

const pkg = await readJson("package.json");
const requiredFiles = [
  "PROJECT_HUB.md",
  "pnpm-workspace.yaml",
  "pnpm-lock.yaml",
  "turbo.json",
  "tsconfig.base.json",
  "README.md",
  "docs/ARCHITECTURE.md",
  "docs/DEVELOPMENT.md",
];

for (const path of requiredFiles) {
  if (!existsSync(join(root, path))) errors.push(`Missing required file: ${path}`);
}

if (pkg) {
  if (pkg.private !== true) errors.push("Root package.json must be private.");
  if (pkg.packageManager !== "pnpm@10.0.0") {
    errors.push("Root package.json must pin packageManager to pnpm@10.0.0.");
  }
  if (pkg.engines?.node !== ">=22") {
    errors.push("Root package.json must declare the Node.js engine requirement as >=22.");
  }
  for (const script of ["build", "dev", "typecheck", "test", "validate:workspace"]) {
    if (!pkg.scripts?.[script]) errors.push(`Missing root script: ${script}`);
  }
}

const workspace = existsSync(join(root, "pnpm-workspace.yaml"))
  ? await readFile(join(root, "pnpm-workspace.yaml"), "utf8")
  : "";

for (const pattern of ['"apps/*"', '"packages/*"']) {
  if (!workspace.includes(pattern)) errors.push(`Workspace configuration is missing ${pattern}.`);
}

if (errors.length) {
  console.error("Workspace validation failed:");
  for (const error of errors) console.error(`- ${error}`);
  process.exitCode = 1;
} else {
  console.log("Workspace validation passed.");
}
