"use client";
import "./dashboard.css";
import { tickets } from "../../lib/stations";
import { useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import {
  Martini,
  Package,
  PanelLeft,
  ChefHat,
  Grid2x2,
  Settings2,
  BookOpen,
  HandPlatter,
  ChartColumn,
  LayoutDashboard,
  Layers,
  CircleHelp,
  Store,
  CalendarDays,
  ArrowUpRight,
  X,
  LogOut,
} from "lucide-react";
import { useLive } from "../../components/live";
import { Logo, Theme } from "../../components/common";
import { Catalogue, Tables, Settings, Form } from "../../components/manage";
import { Queue } from "../../components/queue";
import type { Row } from "../../lib/db";
import { api } from "../../lib/client";
import { toast } from "sonner";
const Platform = dynamic(() => import("../../components/platform"), {
  ssr: false,
});
const Reports = dynamic(() => import("../../components/reports"), {
  ssr: false,
});
const Inventory = dynamic(() => import("../../components/inventory"));
const options = {
  Overview: LayoutDashboard,
  Kitchen: ChefHat,
  Bar: Martini,
  Service: HandPlatter,
  Menu: BookOpen,
  Inventory: Package,
  Tables: Grid2x2,
  Reports: ChartColumn,
  Settings: Settings2,
};
export default function Dashboard() {
  const router = useRouter();
  const { data: d, act, loading, error, busy } = useLive();
  const [selected, select] = useState(""),
    [collapsed, fold] = useState(false);
  useEffect(() => {
    const view = new URLSearchParams(location.search).get("view");
    if (view === "inventory") select("Inventory");
    if (view === "bar") select("Bar");
    if (view === "kitchen") select("Kitchen");
    if (view === "service") select("Service");
  }, []);
  if (!d || error) return loading;
  if (d.platform) return <Platform d={d} act={act} busy={busy} />;
  const tabs = Object.entries(options).filter(([k]) =>
    d.role === "bar"
      ? ["Bar", "Inventory"].includes(k)
      : d.role === "kitchen"
        ? ["Kitchen", "Inventory"].includes(k)
        : d.role === "waiter"
          ? ["Service", "Tables"].includes(k)
          : true,
  );
  const page =
      selected === "Support" || tabs.some(([k]) => k === selected)
        ? selected
        : tabs[0][0],
    r = d.restaurant;
  const boards = {
    Kitchen: tickets(d.orders ?? [], "kitchen"),
    Bar: tickets(d.orders ?? [], "bar"),
  };
  const props = { d, act };
  const go = (key: string) => {
    select(key);
    if (window.innerWidth <= 800) fold(false);
    window.scrollTo(0, 0);
  };
  const title =
    page === "Support"
      ? "Contact support"
      : d.platform
        ? "Platform"
        : !r
          ? "Register your restaurant"
          : d.blocked
            ? "Account status"
            : page;
  const sections = [
    ["Operations", "Overview", "Kitchen", "Bar", "Service"],
    ["Management", "Menu", "Inventory", "Tables", "Reports", "Settings"],
  ];
  const alerts =
    d.stock?.filter((s: Row) => s.balance <= s.threshold).length ?? 0;
  const role = d.role || (d.admin ? "Administrator" : "Account");
  return (
    <div className={"dash " + (collapsed ? "fold" : "")}>
      {collapsed && (
        <button
          className="shade"
          aria-label="Close menu"
          onClick={() => fold(false)}
        />
      )}
      <aside>
        <div className="brandline">
          <Logo />
          <button aria-label="Close navigation" onClick={() => fold(false)}>
            <X size={19} />
          </button>
        </div>
        {r &&
          !d.blocked &&
          sections.map(([label, ...keys]) => {
            const links = tabs.filter(([k]) => keys.includes(k));
            return links.length ? (
              <div key={label}>
                <small>{label}</small>
                {links.map(([k, Icon]) => (
                  <button
                    key={k}
                    title={k}
                    aria-label={k}
                    aria-current={page === k ? "page" : undefined}
                    className="navlink"
                    onClick={() => go(k)}
                  >
                    <Icon />
                    <span>{k}</span>
                    {(k === "Kitchen" || k === "Bar") &&
                      boards[k].some((o: Row) => o.status === "New") && (
                        <b>
                          {
                            boards[k].filter((o: Row) => o.status === "New")
                              .length
                          }
                        </b>
                      )}
                    {k === "Inventory" && alerts > 0 && <b>{alerts}</b>}
                    {k === "Service" && d.calls.length > 0 && (
                      <b>{d.calls.length}</b>
                    )}
                  </button>
                ))}
              </div>
            ) : null;
          })}
        <div className="sideBottom">
          {d.admin && (
            <a
              title="Platform"
              className="navlink"
              href={d.platform ? "/dashboard" : "/dashboard?platform"}
            >
              <Layers />
              <span>{d.platform ? "Restaurants" : "Platform"}</span>
            </a>
          )}
          {!d.platform && (
            <button
              title="Support"
              aria-current={page === "Support" ? "page" : undefined}
              className="navlink"
              onClick={() => go("Support")}
            >
              <CircleHelp />
              <span>Support</span>
            </button>
          )}
          <button
            className="navlink"
            title="Sign out"
            onClick={async () => {
              await api("logout");
              router.replace("/");
            }}
          >
            <LogOut />
            <span>Sign out</span>
          </button>
        </div>
      </aside>
      <main>
        <div className="topline">
          <button aria-label="Toggle sidebar" onClick={() => fold(!collapsed)}>
            <PanelLeft size={20} />
          </button>
          <div className="venue">
            <Store size={18} />
            <strong>{r?.name || title}</strong>
          </div>
          {d.memberships.length > 1 && (
            <select
              aria-label="Switch restaurant"
              value={r?.id || ""}
              onChange={(e) =>
                window.location.assign(
                  new URL(
                    "/dashboard?restaurant=" + e.target.value,
                    location.origin,
                  ),
                )
              }
            >
              {d.memberships.map((m: Row) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          )}
          <div className="grow" />
          <span className="live">Live</span>
          <Theme />
          <div className="userRole">
            <span>{role.slice(0, 1).toUpperCase()}</span>
            {role}
          </div>
        </div>
        <fieldset className="workspace" disabled={busy}>
          {title !== "Bar" && title !== "Kitchen" && title !== "Service" && (
            <div className="pageHead">
              <div>
                <h2>{title}</h2>
                <p>
                  <CalendarDays size={14} />
                  {new Date().toLocaleDateString("en-IN", {
                    timeZone: "Asia/Kolkata",
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </p>
              </div>
              {title === "Overview" && (
                <button className="btn primary" onClick={() => go("Service")}>
                  Open service <ArrowUpRight size={17} />
                </button>
              )}
            </div>
          )}
          {page === "Support" ? (
            <div className="card">
              {" "}
              <Form
                action="contact"
                act={async (a, b) => {
                  try {
                    await api(a, b);
                    toast.success("Request sent");
                    return true;
                  } catch {
                    toast.error("Please retry");
                    return false;
                  }
                }}
              >
                <input required type="email" name="email" placeholder="Email" />
                <input required name="message" placeholder="How can we help?" />
              </Form>
            </div>
          ) : !r ? (
            <Form act={act} action="create" label="Start trial">
              <input name="name" required placeholder="Restaurant name" />
            </Form>
          ) : d.blocked ? (
            <p>
              {r.valid ? r.state : "Subscription expired"} · Contact support to
              activate ordering.
            </p>
          ) : page === "Overview" || page === "Reports" ? (
            <Reports d={d} go={go} reports={page === "Reports"} />
          ) : page === "Inventory" ? (
            <Inventory {...props} />
          ) : page === "Menu" ? (
            <Catalogue {...props} />
          ) : page === "Tables" ? (
            <Tables {...props} />
          ) : page === "Settings" ? (
            <Settings {...props} />
          ) : (
            <Queue
              key={page}
              act={act}
              d={
                page === "Bar" || page === "Kitchen"
                  ? { ...d, orders: boards[page], station: page.toLowerCase() }
                  : d
              }
              floor={page === "Service"}
            />
          )}
        </fieldset>
      </main>
    </div>
  );
}
