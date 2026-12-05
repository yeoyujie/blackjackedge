"use client";

import { useEffect, useRef, useState } from "react";
import { useTable } from "./table-provider";

type User = { name: string; image?: string | null; email: string };

export function AccountButton() {
  const { auth, syncStatus } = useTable();
  const [user, setUser] = useState<User | null>(null);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!auth.enabled) return;
    import("@/lib/auth-client").then(({ authClient }) => authClient.getSession().then((r) => setUser((r.data?.user as User) ?? null)));
  }, [auth.enabled]);

  useEffect(() => {
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const signIn = async (provider: string) => {
    const { authClient } = await import("@/lib/auth-client");
    await authClient.signIn.social({ provider, callbackURL: window.location.pathname });
  };
  const signOut = async () => {
    const { authClient } = await import("@/lib/auth-client");
    await authClient.signOut();
    setUser(null);
  };

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-semibold bg-chalk text-felt-deep hover:bg-white"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- tiny OAuth avatar from arbitrary provider hosts */}
        {user?.image ? <img src={user.image} alt="" className="h-5 w-5 rounded-full" /> : null}
        {user ? user.name.split(" ")[0] : "Sign in"}
      </button>
      {open ? (
        <div role="menu" className="pop absolute right-0 mt-2 w-72 rounded-xl bg-panel-2 p-3 shadow-2xl ring-1 ring-white/10">
          {user ? (
            <>
              <p className="text-sm font-semibold">{user.name}</p>
              <p className="text-xs text-chalk-dim">{user.email}</p>
              <p className="mt-2 text-xs text-chalk-dim">
                Stats sync: <span className={syncStatus === "error" ? "text-bad" : "text-good"}>{syncStatus === "syncing" ? "saving…" : syncStatus === "error" ? "couldn't reach the server" : "up to date"}</span>
              </p>
              <button role="menuitem" onClick={signOut} className="mt-3 w-full rounded-md px-3 py-1.5 text-sm ring-1 ring-white/15 hover:bg-white/5">
                Sign out
              </button>
            </>
          ) : auth.enabled ? (
            <>
              <p className="text-sm text-chalk-dim mb-3">Sign in to sync your accuracy, leaks and history across devices.</p>
              <div className="grid gap-2">
                {auth.providers.map((p) => (
                  <button role="menuitem" key={p.id} onClick={() => signIn(p.id)} className="rounded-md px-3 py-2 text-sm font-semibold ring-1 ring-white/15 hover:bg-white/5">
                    Continue with {p.name}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <p className="text-sm font-semibold">You’re playing as a guest</p>
              <p className="mt-1 text-xs text-chalk-dim leading-relaxed">
                Your stats are saved on this device. Social sign-in (Google, GitHub, Discord, Apple) turns on once the server has a database and OAuth keys. See <code>.env.example</code>.
              </p>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
