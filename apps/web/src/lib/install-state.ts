import "server-only";

import { randomBytes, timingSafeEqual } from "node:crypto";

export const INSTALL_STATE_COOKIE = "project_hub_install_state";

export function createInstallState() {
  return randomBytes(32).toString("base64url");
}

export function isValidInstallState(expected: string | undefined, received: string | null) {
  if (!expected || !received) return false;
  const expectedBuffer = Buffer.from(expected);
  const receivedBuffer = Buffer.from(received);
  return expectedBuffer.length === receivedBuffer.length &&
    timingSafeEqual(expectedBuffer, receivedBuffer);
}
