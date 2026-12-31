import "server-only";

import { randomBytes, timingSafeEqual } from "node:crypto";

export const INSTALL_STATE_COOKIE = "project_hub_install_state";

export function createInstallState(userId: string) {
  const nonce = randomBytes(32).toString("base64url");
  return {
    nonce,
    cookieValue: `${nonce}.${userId}`,
  };
}

export function isValidInstallState(
  cookieValue: string | undefined,
  receivedNonce: string | null,
  userId: string,
) {
  if (!cookieValue || !receivedNonce) return false;
  const [expectedNonce, boundUserId, ...extra] = cookieValue.split(".");
  if (!expectedNonce || !boundUserId || extra.length || boundUserId !== userId) return false;

  const expectedBuffer = Buffer.from(expectedNonce);
  const receivedBuffer = Buffer.from(receivedNonce);
  return expectedBuffer.length === receivedBuffer.length &&
    timingSafeEqual(expectedBuffer, receivedBuffer);
}
