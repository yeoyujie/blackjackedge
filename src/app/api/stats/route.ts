import { headers } from "next/headers";
import { getAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { mergeSessions } from "@/session/stats";
import { EMPTY_SESSION, type SessionData } from "@/session/types";
import { parseAppearance } from "@/theme/appearance";

let tableReady: Promise<unknown> | null = null;
const ensureTable = () =>
  (tableReady ??= db().query(
    `CREATE TABLE IF NOT EXISTS player_stats (user_id TEXT PRIMARY KEY, data JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`,
  ));

async function userId(): Promise<string | null> {
  const auth = getAuth();
  if (!auth) return null;
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user.id ?? null;
}

async function load(id: string): Promise<SessionData> {
  await ensureTable();
  const { rows } = await db().query<{ data: SessionData }>("SELECT data FROM player_stats WHERE user_id = $1", [id]);
  return rows[0]?.data ?? EMPTY_SESSION;
}

export async function GET() {
  const id = await userId();
  if (!id) return Response.json({ error: "Sign in to sync stats." }, { status: 401 });
  return Response.json(await load(id));
}

function isSession(x: unknown): x is SessionData {
  const s = x as SessionData;
  return !!s && Array.isArray(s.decisions) && Array.isArray(s.rounds) && typeof s.updatedAt === "number";
}

/** Merges the client's session into the stored one and returns the merged result. */
export async function PUT(req: Request) {
  const id = await userId();
  if (!id) return Response.json({ error: "Sign in to sync stats." }, { status: 401 });
  const body: unknown = await req.json().catch(() => null);
  if (!isSession(body)) return Response.json({ error: "Expected { decisions, rounds, updatedAt }." }, { status: 400 });
  const incoming: SessionData = { ...body, appearance: parseAppearance(body.appearance) ?? undefined };
  const merged = mergeSessions(await load(id), incoming);
  await db().query(
    `INSERT INTO player_stats (user_id, data, updated_at) VALUES ($1, $2, now())
     ON CONFLICT (user_id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
    [id, JSON.stringify(merged)],
  );
  return Response.json(merged);
}
