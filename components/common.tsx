"use client";
import Link from "next/link";
import { Moon, Sun, Utensils } from "lucide-react";
import { brand } from "../lib/client";
import { useState, useEffect } from "react";
export function Logo() {
  return (
    <Link href="/" className="logo">
      <span>
        <Utensils size={21} />
      </span>
      {brand}
    </Link>
  );
}
export function Theme() {
  const [dark, set] = useState(false);
  useEffect(() => set(localStorage.theme === "dark"), []);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);
  return (
    <button
      aria-label="Switch theme"
      onClick={() => {
        localStorage.theme = dark ? "light" : "dark";
        set(!dark);
      }}
    >
      {dark ? <Sun /> : <Moon size={19} />}
    </button>
  );
}
