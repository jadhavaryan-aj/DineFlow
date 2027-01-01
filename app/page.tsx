"use client";
import "@fontsource-variable/fraunces/wght.css";
import "@fontsource-variable/fraunces/wght-italic.css";
import "./landing.css";
import { useState, useEffect } from "react";
import {
  ArrowRight,
  Menu,
  X,
  Check,
  ScanLine,
  ChefHat,
  ChartNoAxesCombined,
  HandPlatter,
  ChevronDown,
  ArrowUpRight,
  CircleCheck,
  CalendarDays,
  Smartphone,
} from "lucide-react";
import { Logo, Theme } from "../components/common";
import { Preview } from "../components/landing-preview";
import { api, brand, money } from "../lib/client";
import { toast } from "sonner";

const features = [
  [
    ScanLine,
    "QR menus",
    "Change a price or mark a dish sold out without reprinting menus.",
  ],
  [
    ChefHat,
    "Kitchen tickets",
    "Give cooks the table number, quantities and notes in one place.",
  ],
  [
    HandPlatter,
    "Table service",
    "See ready dishes, waiter calls and bill requests on a phone.",
  ],
  [
    ChartNoAxesCombined,
    "Sales reports",
    "Check daily collections, review monthly totals and export a CSV.",
  ],
] as const;
const steps = [
  [
    "Choose a few tables",
    "Add your menu, set prices and print a unique QR code for each table.",
  ],
  [
    "Try a busy shift",
    "Guests order from their phones. Your staff can still take orders for anyone who prefers it.",
  ],
  [
    "Review the month",
    "Compare order times, average receipts and staff feedback before you decide whether to continue.",
  ],
];
const faqs = [
  [
    "Do guests need an app or an account?",
    "No. Guests scan the table QR code and order in their phone browser.",
  ],
  [
    "Can my staff still take orders?",
    "Yes. A waiter can choose the table, open the same menu and enter the order for a guest.",
  ],
  [
    "How do I receive payments?",
    "Guests can pay at the counter or scan your merchant UPI QR. Your team verifies receipt before marking the bill paid.",
  ],
  [
    "What do I need in the kitchen?",
    "A connected tablet, laptop or desktop with a browser. The kitchen screen shows new tickets, cooking notes and pickup status.",
  ],
  [
    "When does the free trial start?",
    "The 30 days begin at registration. Ordering opens after approval. There’s no automatic charge when the trial ends.",
  ],
  [
    "How do the plans differ?",
    "All current plans use the same ordering and service tools. Start with Starter. Contact us before choosing a higher tier to discuss your setup and support needs.",
  ],
];
export default function Home() {
  const [open, set] = useState(false),
    [sending, send] = useState(false),
    [sent, done] = useState(false);
  const [prices, update] = useState<Record<string, number | null>>({
    Starter: 599,
    Growth: 999,
    Premium: 1999,
    Enterprise: null,
  });
  useEffect(() => {
    api("pricing")
      .then(({ plans }) =>
        update(
          Object.fromEntries(
            plans.map((p: { name: string; price: number | null }) => [
              p.name,
              p.price,
            ]),
          ),
        ),
      )
      .catch(() => {});
  }, []);
  return (
    <main className="landing">
      <header>
        <nav className="landWrap">
          <Logo />
          <div
            id="landLinks"
            className={open ? "show" : ""}
            onClick={() => set(false)}
          >
            {[
              ["Features", "features"],
              ["How it works", "how"],
              ["Pricing", "pricing"],
              ["FAQs", "faq"],
            ].map(([title, id]) => (
              <a key={id} href={"#" + id}>
                {title}
              </a>
            ))}
          </div>
          <div className="landActions">
            <Theme />
            <a href="/login">Log in</a>
            <a className="btn primary" href="/login?trial">
              Start free trial <ArrowUpRight size={16} />
            </a>
            <button
              className="mobileLinks"
              aria-label="Navigation"
              aria-expanded={open}
              aria-controls="landLinks"
              onClick={() => set(!open)}
            >
              {open ? <X /> : <Menu />}
            </button>
          </div>
        </nav>
      </header>
      <section className="landHero">
        <div className="landWrap landStage">
          <div className="landPitch">
            <span className="kicker">
              <span />
              QR ordering for restaurants & cafés
            </span>
            <h1>
              Make every
              <br />
              <em>table count.</em>
            </h1>
            <p>
              Let guests order from their phones. Send every dish straight to
              the kitchen and keep your team in sync through the rush.
            </p>
            <div className="heroButtons">
              <a className="btn primary" href="/login?trial">
                Start free trial <ArrowRight size={18} />
              </a>
              <a className="btn demoButton" href="#demo">
                <CalendarDays size={17} />
                Book a demo
              </a>
            </div>
            <div className="promises">
              <span>
                <Check />
                30 days free
              </span>
              <span>
                <Check />
                0% order commission
              </span>
            </div>
            <a href="#preview" className="tryLink">
              <Smartphone size={16} />
              Try the interactive menu
            </a>
          </div>
          <Preview />
        </div>
      </section>
      <section id="features">
        <div className="landWrap featureGrid">
          {features.map(([Icon, title, copy]) => (
            <article key={title}>
              <i>
                <Icon size={23} />
              </i>
              <h3>{title}</h3>
              <p>{copy}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="landWrap trialWalk" id="how">
        <div className="barPhoto">
          <img
            loading="lazy"
            src="/coffee-bar.jpg"
            alt="Barista preparing a pour-over coffee"
          />
          <div>
            <span>30</span>days to try it
            <br />
            at your place
          </div>
        </div>
        <div>
          <small className="kicker">How it works</small>
          <h2>
            Start with one <em>section.</em>
          </h2>
          {steps.map(([title, copy], i) => (
            <article key={title}>
              <span>0{i + 1}</span>
              <div>
                <h3>{title}</h3>
                <p>{copy}</p>
              </div>
            </article>
          ))}
          <a href="#demo" className="textDemo">
            Plan a trial with us <ArrowRight size={18} />
          </a>
        </div>
      </section>
      <section id="pricing">
        <div className="landWrap">
          <small className="kicker">Monthly pricing</small>
          <h2>
            Keep every rupee <em>of the order.</em>
          </h2>
          <p>One monthly fee. No commission on your food or drinks.</p>
          <div className="prices">
            {["Starter", "Growth", "Premium", "Enterprise"].map((plan, i) => (
              <article key={plan}>
                <h3>{plan}</h3>
                <div>
                  <strong>
                    {prices[plan] == null ? "Custom" : money(prices[plan])}
                  </strong>
                  {prices[plan] != null && <small>/ month</small>}
                </div>
                <a
                  className={"btn " + (i === 0 ? "primary" : "outlineBtn")}
                  href={i === 0 ? "/login?trial" : "#demo"}
                >
                  {i === 0 ? "Start free trial" : "Talk to us"}
                  <ArrowUpRight size={16} />
                </a>
              </article>
            ))}
          </div>
          <p className="planNote">
            All plans currently include the same core tools. We recommend
            Starter for your first location.
          </p>
        </div>
      </section>
      <section className="landWrap faqDemo" id="faq">
        <div>
          <small className="kicker">FAQs</small>
          <h2>
            Before you <em>start.</em>
          </h2>
          {faqs.map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <ChevronDown size={18} />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
        <div className="demoBox" id="demo">
          {sent ? (
            <div role="status">
              <CircleCheck size={38} />
              <h2>Request received.</h2>
              <p>We’ll use the email you provided to arrange a walkthrough.</p>
              <button className="btn outlineBtn" onClick={() => done(false)}>
                Send another request
              </button>
            </div>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                send(true);
                try {
                  await api("contact", {
                    email: f.get("email"),
                    message:
                      "Demo request · " +
                      f.get("venue") +
                      " · " +
                      f.get("message"),
                  });
                  done(true);
                } catch (err) {
                  toast.error((err as Error).message);
                } finally {
                  send(false);
                }
              }}
            >
              <small className="kicker">Personal walkthrough</small>
              <h2>Book a demo</h2>
              <p>
                See how {brand} would work at your tables, from the first scan
                to the final bill.
              </p>
              <label>
                Restaurant or café
                <input
                  required
                  name="venue"
                  maxLength={100}
                  placeholder="Your venue name"
                />
              </label>
              <label>
                Email
                <input
                  name="email"
                  required
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                />
              </label>
              <label>
                What would you like to see? <span>(optional)</span>
                <textarea
                  name="message"
                  maxLength={450}
                  placeholder="Tell us about your team or a good time to talk."
                />
              </label>
              <button className="btn primary" disabled={sending}>
                {sending ? "Sending…" : "Request a demo"}
                <ArrowRight size={17} />
              </button>
            </form>
          )}
        </div>
      </section>
      <footer>
        <div className="landWrap">
          <Logo />
          <span>
            © {new Date().getFullYear()} {brand}
          </span>
          <a href="/login">
            Restaurant login <ArrowUpRight size={16} />
          </a>
        </div>
      </footer>
    </main>
  );
}
