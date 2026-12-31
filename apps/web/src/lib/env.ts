function requiredValue(name: string, value: string | undefined): string {
  if (!value?.trim()) throw new Error(`Missing required environment variable: ${name}`);
  return value.trim();
}

export const publicEnv = {
  supabaseUrl: () => requiredValue("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL),
  supabasePublishableKey: () => requiredValue("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
  siteUrl: () => requiredValue("NEXT_PUBLIC_SITE_URL", process.env.NEXT_PUBLIC_SITE_URL),
};

export const serverEnv = {
  supabaseServiceRoleKey: () => requiredValue("SUPABASE_SERVICE_ROLE_KEY", process.env.SUPABASE_SERVICE_ROLE_KEY),
  githubAppId: () => requiredValue("GITHUB_APP_ID", process.env.GITHUB_APP_ID),
  githubAppSlug: () => requiredValue("GITHUB_APP_SLUG", process.env.GITHUB_APP_SLUG),
  githubAppClientId: () => requiredValue("GITHUB_APP_CLIENT_ID", process.env.GITHUB_APP_CLIENT_ID),
  githubAppClientSecret: () => requiredValue("GITHUB_APP_CLIENT_SECRET", process.env.GITHUB_APP_CLIENT_SECRET),
  githubAppPrivateKey: () => requiredValue("GITHUB_APP_PRIVATE_KEY", process.env.GITHUB_APP_PRIVATE_KEY).replace(/\\n/g, "\n"),
};
