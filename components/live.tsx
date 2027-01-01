"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../lib/client";
import type { Row } from "../lib/db";
import { toast } from "sonner";
export type Act = (action: string, data?: Row) => Promise<boolean>;
export function useLive(guest = false) {
  const router = useRouter();
  const [data, set] = useState<Row>(),
    [error, fail] = useState(""),
    [busy, lock] = useState(false);
  const menu = useRef<Row | null>(null);
  const ctx = useRef<Row>({}),
    resume = useRef(0),
    failures = useRef(0),
    pending = useRef(false);
  const act = useCallback(
    async (action: string, b: Row = {}) => {
      if (pending.current && ["open", "read"].includes(action)) return false;
      if (action !== "read") lock(true);
      pending.current = true;
      try {
        const cached = guest && action === "read" ? menu.current : null;
        const d = await api(action, {
          ...ctx.current,
          ...b,
          menuVersion: cached?.menuVersion,
        });
        if (guest && d.menuUnchanged && cached) Object.assign(d, cached);
        if (guest && d.menuVersion && !d.menuUnchanged) {
          const { items, categories, variants, extras, menuVersion } = d;
          menu.current = { items, categories, variants, extras, menuVersion };
        }
        failures.current = resume.current = 0;
        if (action === "create") {
          ctx.current.restaurant = d.id;
          set(await api("read", ctx.current));
          return true;
        }
        if (d.session) {
          ctx.current.session = d.session;
          sessionStorage.setItem(ctx.current.token, d.session);
        }
        set(d);
        if (action === "remove") set(await api("read", ctx.current));
        fail("");
        if (!["open", "read", "call"].includes(action))
          toast.success(
            (
              {
                order: "Order sent",
                pay: "Payment confirmed",
                done: "Request completed",
                advance:
                  b.status === "Ready" ? "Order served" : "Ticket updated",
                availability: "Table updated",
              } as Record<string, string>
            )[action] || "Saved",
            { duration: 1800 },
          );
        return true;
      } catch (e) {
        const retry = (e as { retry?: number }).retry;
        if (retry || action === "read" || action === "open")
          resume.current =
            Date.now() +
            1000 *
              (retry || Math.min(60, 3 * 2 ** Math.min(++failures.current, 5)));
        const msg = (e as Error).message;
        if (msg === "Please sign in")
          router.replace(ctx.current.platform ? "/login?platform" : "/login");
        if (["open", "read"].includes(action)) fail(msg);
        else toast.error(msg);
        return false;
      } finally {
        pending.current = false;
        lock(false);
      }
    },
    [router, guest],
  );
  useEffect(() => {
    menu.current = null;
    const params = new URLSearchParams(location.search);
    const token = params.get("table");
    if (guest && !token) {
      fail("Scan your table QR to open the menu.");
      return;
    }
    if (!pending.current)
      ctx.current = guest
        ? { token, session: sessionStorage.getItem(token!) }
        : {
            restaurant: params.get("restaurant"),
            platform: params.has("platform"),
          };
    void act(guest && !ctx.current.session ? "open" : "read");
    const timer = setInterval(() => {
      if (!document.hidden && Date.now() >= resume.current)
        void act(guest && !ctx.current.session ? "open" : "read");
    }, 6000);
    return () => clearInterval(timer);
  }, [act, guest]);
  const loading = (
    <div className="center">
      <div className="stack w-full max-w-sm">
        {error ? (
          <>
            <p>{error}</p>
            <button
              className="btn primary"
              onClick={() => {
                if (guest) sessionStorage.removeItem(ctx.current.token);
                location.reload();
              }}
            >
              Try again
            </button>
          </>
        ) : (
          <div aria-label="Loading" className="card h-64 animate-pulse" />
        )}
      </div>
    </div>
  );
  return { data, act, busy, loading, error };
}
