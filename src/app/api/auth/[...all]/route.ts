import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/lib/auth";

const disabled = () =>
  Response.json({ error: "Sign-in is not configured on this server. Set DATABASE_URL, BETTER_AUTH_SECRET and at least one OAuth provider." }, { status: 503 });

export async function GET(req: Request) {
  const auth = getAuth();
  return auth ? toNextJsHandler(auth).GET(req) : disabled();
}

export async function POST(req: Request) {
  const auth = getAuth();
  return auth ? toNextJsHandler(auth).POST(req) : disabled();
}
