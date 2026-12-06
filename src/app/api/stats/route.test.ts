import { beforeEach, describe, expect, it, vi } from "vitest";

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/auth", () => ({ getAuth: () => ({ api: { getSession: async () => ({ user: { id: "u1" } }) } }) }));
vi.mock("@/lib/db", () => ({ db: () => ({ query }) }));

// Each test gets a fresh route module, as a cold-started server instance would.
async function route() {
  vi.resetModules();
  return import("./route");
}

beforeEach(() => {
  query.mockReset();
  query.mockResolvedValue({ rows: [] });
});

describe("/api/stats", () => {
  it("retries creating the table after a transient database error", async () => {
    const { GET } = await route();
    query.mockRejectedValueOnce(new Error("connection reset"));
    await expect(GET()).rejects.toThrow("connection reset");

    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ decisions: [], rounds: [], updatedAt: 0 });
  });

  it("stores only the well-formed records from a sync", async () => {
    const { PUT } = await route();
    const round = { roundId: 1, ts: 1000, bet: 10, net: -10, bankrollAfter: 990, drill: false };
    const body = { decisions: [{ id: "junk" }], rounds: [round, { ...round, ts: "later" }], updatedAt: 5 };
    const res = await PUT(new Request("http://test/api/stats", { method: "PUT", body: JSON.stringify(body) }));

    expect(res.status).toBe(200);
    const [, [, stored]] = query.mock.calls.find(([sql]) => String(sql).startsWith("INSERT"))!;
    expect(JSON.parse(stored)).toEqual({ decisions: [], rounds: [round], updatedAt: 5 });
  });

  it("clears the stored history when a device syncs Clear stats", async () => {
    const { PUT } = await route();
    const round = { roundId: 1, ts: 1000, bet: 10, net: -10, bankrollAfter: 990, drill: false };
    query.mockImplementation(async (sql: string) => (sql.startsWith("SELECT") ? { rows: [{ data: { decisions: [], rounds: [round], updatedAt: 1000 } }] } : { rows: [] }));
    const body = { decisions: [], rounds: [], updatedAt: 3000, clearedAt: 3000 };
    const res = await PUT(new Request("http://test/api/stats", { method: "PUT", body: JSON.stringify(body) }));

    expect(await res.json()).toEqual(body);
    const [, [, stored]] = query.mock.calls.find(([sql]) => String(sql).startsWith("INSERT"))!;
    expect(JSON.parse(stored)).toEqual(body);
  });
});
