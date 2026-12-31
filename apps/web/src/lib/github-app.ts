import "server-only";

import { createGitHubAppAuthAdapter } from "@project-hub/github";
import { serverEnv } from "@/lib/server-env";

export function createGitHubApp() {
  return createGitHubAppAuthAdapter({
    appId: serverEnv.githubAppId(),
    clientId: serverEnv.githubAppClientId(),
    clientSecret: serverEnv.githubAppClientSecret(),
    privateKey: serverEnv.githubAppPrivateKey(),
  });
}
