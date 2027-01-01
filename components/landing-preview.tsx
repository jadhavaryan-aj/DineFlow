"use client";
import { useState } from "react";
import {
  Plus,
  Minus,
  Check,
  ConciergeBell,
  ChefHat,
  ArrowRight,
  RotateCcw,
  ShoppingBag,
  Coffee,
  Utensils,
  Signal,
  Wifi,
  BatteryFull,
} from "lucide-react";
import { money } from "../lib/client";

const menus = [
  {
    name: "Masala House",
    featured: "Butter Chicken",
    cover: "1603894584373-5ac82b2ae398",
    dishes: [
      {
        name: "Butter Chicken",
        price: 349,
        image: "1603894584373-5ac82b2ae398",
      },
      { name: "Paneer Tikka", price: 249, image: "1567188040759-fb8a883dc6d8" },
      { name: "Masala Chai", price: 69, image: "1544787219-7f47ccb76574" },
    ],
  },
  {
    name: "Corner Café",
    featured: "Café Latte",
    cover: "latte",
    dishes: [
      { name: "Café Latte", price: 149, image: "latte" },
      {
        name: "Punjabi Samosa",
        price: 89,
        image: "1601050690597-df0568f70950",
      },
      { name: "Masala Chai", price: 69, image: "1544787219-7f47ccb76574" },
    ],
  },
];
export function Preview() {
  const [kind, change] = useState(0),
    [qty, set] = useState([1, 0, 1]),
    [step, show] = useState(0);
  const m = menus[kind];
  const count = qty.reduce((s, n) => s + n, 0);
  const total = qty.reduce((s, n, i) => s + n * m.dishes[i].price, 0);
  function reset(n: number) {
    change(n);
    set([1, 0, 1]);
    show(0);
  }
  const stages = ["Menu", "Your cart", "Kitchen ticket", "Ready to serve"];
  return (
    <div className="tryPreview" id="preview">
      <div className="venuePicker">
        {["Restaurant", "Café"].map((name, i) => {
          const Icon = i ? Coffee : Utensils;
          return (
            <button
              key={name}
              onClick={() => reset(i)}
              aria-pressed={kind === i}
            >
              <Icon size={14} />
              {name}
            </button>
          );
        })}
      </div>
      <div className="handset">
        <div className="signalLine">
          9:41
          <i />
          <Signal size={13} />
          <Wifi size={13} />
          <BatteryFull size={15} />
        </div>
        <div className="miniHeader">
          <i>
            <ConciergeBell size={19} />
          </i>
          <b>{m.name}</b>
          <small>Table 04</small>
        </div>
        {step === 0 ? (
          <div
            className="dishCover"
            style={{
              backgroundImage:
                "linear-gradient(90deg,#17120dee,transparent),url(/" +
                m.cover +
                ".jpg)",
            }}
          >
            <small>MENU SPOTLIGHT</small>
            <strong>{m.featured}</strong>
          </div>
        ) : (
          <div className="sampleStatus">
            <ChefHat size={30} />
            {step === 1
              ? "Review your order"
              : step === 2
                ? "Sent to the kitchen"
                : "Time for pickup"}
          </div>
        )}
        <div className="sampleTitle">
          <strong>{stages[step]}</strong>
          {step === 1 ? (
            <button onClick={() => show(0)}>Back</button>
          ) : (
            <small>
              {count} {count === 1 ? "item" : "items"}
            </small>
          )}
        </div>
        <div className="sampleList">
          {m.dishes.map((x, i) =>
            step && !qty[i] ? null : (
              <div key={x.name}>
                <img src={"/" + x.image + ".jpg"} alt="" />
                <div>
                  <b>{x.name}</b>
                  <small>{money(x.price)}</small>
                </div>
                {step <= 1 ? (
                  <div className="sampleQty">
                    {!!qty[i] && (
                      <>
                        <button
                          aria-label={"Remove " + x.name}
                          onClick={() =>
                            set(qty.map((n, j) => (j === i ? n - 1 : n)))
                          }
                        >
                          <Minus size={13} />
                        </button>
                        {qty[i]}
                      </>
                    )}
                    <button
                      aria-label={"Add " + x.name}
                      onClick={() =>
                        set(
                          qty.map((n, j) => (j === i ? Math.min(n + 1, 9) : n)),
                        )
                      }
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                ) : (
                  <strong>× {qty[i]}</strong>
                )}
              </div>
            ),
          )}
          {!count && step === 1 && (
            <button onClick={() => show(0)}>Choose a dish</button>
          )}
        </div>
        <button
          className="phoneCta"
          onClick={() => (step === 3 ? reset(kind) : show(step + 1))}
          disabled={!count}
        >
          <ShoppingBag size={15} />
          {money(total)}
          <span>
            {["View cart", "Place order", "Mark ready", "Try again"][step]}
          </span>
          {step === 3 ? <RotateCcw size={15} /> : <ArrowRight size={15} />}
        </button>
      </div>
      <div className="orderPing" aria-live="polite">
        <i>{step >= 2 ? <Check /> : <ChefHat />}</i>
        <div>
          <b>
            {step === 3
              ? "Ready for pickup"
              : step === 2
                ? "Order received"
                : "Kitchen preview"}
          </b>
          <small>
            Table 04 · {step < 2 ? "Sample order" : count + " items"}
          </small>
        </div>
      </div>
    </div>
  );
}
