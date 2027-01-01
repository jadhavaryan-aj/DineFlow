import type { Row } from "./db";
export const brand = process.env.NEXT_PUBLIC_BRAND || "DineFlow";
export const money = (n: number) => "₹" + n.toLocaleString("en-IN");
export const date = (n: string | Date) =>
  new Date(n).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" });
export async function api(action: string, data: Row = {}) {
  const res = await fetch("/api", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ ...data, action }),
  });
  if (res.status === 401) throw Error("Please sign in");
  const result = await res.json();
  if (!res.ok)
    throw Object.assign(Error(result.error), {
      retry: Number(res.headers.get("Retry-After")),
    });
  return result;
}
