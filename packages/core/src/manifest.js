export const MAX_DOCUMENT_PATH_LENGTH = 1024;

export function validateDocumentPath(path) {
  if (typeof path !== "string" || path.length === 0 || path.length > MAX_DOCUMENT_PATH_LENGTH) {
    return { valid: false, reason: "Document path must be a non-empty relative path of at most 1024 characters." };
  }
  if (path.startsWith("/") || path.startsWith("\\") || path.includes("\\")) {
    return { valid: false, reason: "Absolute paths and backslashes are not allowed." };
  }
  if (/%2f|%5c/i.test(path) || /[\u0000-\u001f\u007f]/.test(path)) {
    return { valid: false, reason: "Encoded separators and control characters are not allowed." };
  }
  const segments = path.split("/");
  if (segments.some((segment) => segment === "" || segment === "." || segment === "..")) {
    return { valid: false, reason: "Empty, dot, and parent-directory path segments are not allowed." };
  }
  return { valid: true, path };
}

export function validateManifestShape(manifest) {
  const errors = [];
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
    return { valid: false, errors: ["Manifest must be an object."] };
  }
  if (typeof manifest.phms_version !== "string" || manifest.phms_version.length === 0) {
    errors.push("Manifest must declare phms_version.");
  }
  if (!manifest.project || typeof manifest.project !== "object" || Array.isArray(manifest.project)) {
    errors.push("Manifest must contain a project object.");
  } else {
    if (typeof manifest.project.id !== "string" || !manifest.project.id.trim()) errors.push("Project ID is required.");
    if (typeof manifest.project.name !== "string" || !manifest.project.name.trim()) errors.push("Project name is required.");
  }
  if (!Array.isArray(manifest.documents)) {
    errors.push("Manifest documents must be an array.");
  } else {
    const ids = new Set();
    manifest.documents.forEach((document, index) => {
      const prefix = `Document at index ${index}`;
      if (!document || typeof document !== "object" || Array.isArray(document)) {
        errors.push(`${prefix} must be an object.`);
        return;
      }
      if (typeof document.id !== "string" || !document.id.trim()) {
        errors.push(`${prefix} must have an ID.`);
      } else if (ids.has(document.id)) {
        errors.push(`Duplicate document ID: ${document.id}.`);
      } else {
        ids.add(document.id);
      }
      if (typeof document.title !== "string" || !document.title.trim()) errors.push(`${prefix} must have a title.`);
      if (typeof document.type !== "string" || !document.type.trim()) errors.push(`${prefix} must have a type.`);
      const pathResult = validateDocumentPath(document.path);
      if (!pathResult.valid) errors.push(`${prefix} has an invalid path: ${pathResult.reason}`);
      if (document.required !== undefined && typeof document.required !== "boolean") {
        errors.push(`${prefix} required must be a boolean when supplied.`);
      }
    });
  }
  return { valid: errors.length === 0, errors };
}
