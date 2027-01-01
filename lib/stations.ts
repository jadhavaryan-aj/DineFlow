import type { Row } from "./db";
export const mixed = (o: Row) => Boolean(o.kitchen_status && o.bar_status);
export const pickup = (o: Row) =>
  o.status === "Ready" ||
  o.kitchen_status === "Ready" ||
  o.bar_status === "Ready";
export function tickets(orders: Row[], station: "kitchen" | "bar") {
  return orders.flatMap((order) => {
    const status =
      order[station + "_status"] ??
      (station === "kitchen" && !order.bar_status ? order.status : null);
    if (!status) return [];
    return [
      {
        ...order,
        status,
        station,
        lines: order.lines.filter(
          (l: Row) => (l.station ?? "kitchen") === station,
        ),
      },
    ];
  });
}
