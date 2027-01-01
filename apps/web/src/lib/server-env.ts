import "server-only";

function requiredValue(name: string, value: string | undefined): string {
  if (!value?.trim()) throw new Error(`Missing required environment variable: ${name}`);
  return value.trim();
}

export const serverEnv = {
  supabaseServiceRoleKey: () => requiredValue("SUPABASE_SERVICE_ROLE_KEY", process.env.SUPABASE_SERVICE_ROLE_KEY),
  githubAppId: () => requiredValue("GITHUB_APP_ID", process.env.GITHUB_APP_ID),
  githubAppSlug: () => requiredValue("GITHUB_APP_SLUG", process.env.GITHUB_APP_SLUG),
  githubAppClientId: () => requiredValue("GITHUB_APP_CLIENT_ID", process.env.GITHUB_APP_CLIENT_ID),
  githubAppClientSecret: () => requiredValue("GITHUB_APP_CLIENT_SECRET", process.env.GITHUB_APP_CLIENT_SECRET),
  githubAppPrivateKey: () => requiredValue("GITHUB_APP_PRIVATE_KEY", process.env.GITHUB_APP_PRIVATE_KEY).replace(/\\n/g, "\n"),
  githubAppWebhookSecret: () => requiredValue("GITHUB_APP_WEBHOOK_SECRET", process.env.GITHUB_APP_WEBHOOK_SECRET),
  cronSecret: () => requiredValue("CRON_SECRET", process.env.CRON_SECRET),
};
