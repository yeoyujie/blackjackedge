import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { authConfig, PROVIDERS } from "./auth-config";
import { db } from "./db";

function build() {
  const cfg = authConfig();
  if (!cfg.enabled) return null;
  const socialProviders = Object.fromEntries(
    PROVIDERS.filter((p) => cfg.providers.some((c) => c.id === p.id)).map((p) => [
      p.id,
      { clientId: process.env[p.idEnv]!, clientSecret: process.env[p.secretEnv]! },
    ]),
  );
  return betterAuth({
    database: db(),
    socialProviders,
    session: { cookieCache: { enabled: true, maxAge: 5 * 60 } },
    plugins: [nextCookies()],
  });
}

const g = globalThis as unknown as { __auth?: ReturnType<typeof build> };
/** Null when auth isn't configured — the app then runs in guest-only mode. */
export function getAuth() {
  if (g.__auth === undefined) g.__auth = build();
  return g.__auth;
}
