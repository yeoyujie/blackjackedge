/** Server-only view of which sign-in options are configured. Safe to pass to the client (no secrets). */
export type ProviderId = "google" | "github" | "discord" | "apple";

export const PROVIDERS: { id: ProviderId; name: string; idEnv: string; secretEnv: string }[] = [
  { id: "google", name: "Google", idEnv: "GOOGLE_CLIENT_ID", secretEnv: "GOOGLE_CLIENT_SECRET" },
  { id: "github", name: "GitHub", idEnv: "GITHUB_CLIENT_ID", secretEnv: "GITHUB_CLIENT_SECRET" },
  { id: "discord", name: "Discord", idEnv: "DISCORD_CLIENT_ID", secretEnv: "DISCORD_CLIENT_SECRET" },
  { id: "apple", name: "Apple", idEnv: "APPLE_CLIENT_ID", secretEnv: "APPLE_CLIENT_SECRET" },
];

export interface AuthConfig {
  enabled: boolean;
  providers: { id: ProviderId; name: string }[];
}

export function authConfig(): AuthConfig {
  const base = !!(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET);
  const providers = PROVIDERS.filter((p) => process.env[p.idEnv] && process.env[p.secretEnv]).map(({ id, name }) => ({ id, name }));
  return { enabled: base && providers.length > 0, providers: base ? providers : [] };
}
