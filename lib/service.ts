import { HttpError } from "./http";
import { inventory, changeStock } from "./inventory";
import { checkout, paymentMode } from "./razorpay";
import { invalidateMenu, menuFor } from "./menu-cache";
import { traffic } from "./limits";
import { z } from "zod";
import { transaction, local, type Row } from "./db";
import { place, ensure, advance } from "./orders";
const name = z.string().trim().min(1).max(90),
  id = z.uuid(),
  price = z.coerce.number().int().min(0).max(100000);
const picture = z
  .string()
  .max(800)
  .regex(/^(https:\/\/[^\s]+|\/photos\/[\w-]+(?:\?fit=contain)?|\/[\w.-]+)?$/);
export async function run(
  b: Row,
  user: { id: string; email: string } | null,
  ip: string,
) {
  const a = name.parse(b.action);
  await traffic(a, ip, user?.id, b.token, b.session);
  let edited = "";
  const result = await transaction(async (q) => {
    if (a === "pricing")
      return { plans: await q("select name,price from subscription_plans") };
    if (a === "contact") {
      await q("insert into requests(email,message) values($1,$2)", [
        z.email().parse(b.email),
        z.string().trim().min(2).max(600).parse(b.message),
      ]);
      return {};
    }
    let r = "",
      role = "",
      session = "",
      table = "",
      admin = false;
    const uid = user?.id ?? null;
    let memberships: Row[] = [];
    let staff: Row[] = [];
    if (
      b.token &&
      ![
        "open",
        "read",
        "call",
        "order",
        "feedback",
        "checkout",
        "verify",
        "simulate",
      ].includes(a)
    )
      throw Error("Access denied");
    if (b.token) {
      await q("select set_config('app.qr',$1,true)", [id.parse(b.token)]);
      const [t] = await q(
        "select * from restaurant_tables where token=$1 and available for share",
        [id.parse(b.token)],
      );
      ensure(t, "This table is closed or the QR has changed");
      r = t.restaurant_id;
      table = t.label;
      role = "guest";
      if (a === "open") {
        const [s] = await q(
          "insert into table_sessions(restaurant_id,table_id) values($1,$2) returning id",
          [r, t.id],
        );
        session = s.id;
      } else {
        const [s] = await q(
          "select id from table_sessions where id=$1 and table_id=$2 and expires>now()",
          [id.parse(b.session), t.id],
        );
        ensure(s, "Session expired. Scan again.");
        session = s.id;
      }
    } else {
      ensure(user);
      await q("select set_config('app.actor',$1,true)", [uid]);
      const [profile] =
        user.id && !local
          ? await q("select admin from profiles where id=$1", [uid])
          : await q(
              "insert into profiles(id,email) values($1,$2) on conflict(id) do update set email=excluded.email returning admin",
              [uid, user.email.toLowerCase()],
            );
      admin = profile.admin;
      memberships = await q(
        "select r.id,r.name,m.role from restaurants r join restaurant_members m on m.restaurant_id=r.id where user_id=$1 order by r.created_at,r.id",
        [uid],
      );
      if (a === "create") {
        ensure(
          !memberships.some((m) => m.role === "owner"),
          "Trial already registered",
        );
        const [newR] = await q(
          "insert into restaurants(name) values($1) returning id",
          [name.parse(b.name)],
        );
        await q("insert into restaurant_members values($1,$2,'owner')", [
          newR.id,
          uid,
        ]);
        await q("insert into subscriptions(restaurant_id) values($1)", [
          newR.id,
        ]);
        await q(
          "insert into audit_logs(restaurant_id,actor,action) values($1,$2,'create')",
          [newR.id, uid],
        );
        return { id: newR.id };
      }
      if (b.platform) {
        ensure(admin);
        await q("select set_config('app.platform','yes',true)");
        if (a === "state")
          await q("update restaurants set state=$1 where id=$2", [
            z.enum(["active", "suspended"]).parse(b.state),
            id.parse(b.id),
          ]);
        else if (a === "plan") {
          const changed = await q(
            "update subscriptions set plan=$1,paid=true,expires=greatest(expires,now())+interval '1 month' where restaurant_id=$2 and date_trunc('milliseconds',expires)=$3::timestamptz returning restaurant_id",
            [
              name.parse(b.plan),
              id.parse(b.id),
              z.iso.datetime().parse(b.expectedExpiry),
            ],
          );
          ensure(changed.length, "Subscription changed. Refresh and retry.");
        } else if (a === "price")
          await q("update subscription_plans set price=$1 where name=$2", [
            b.price === null && b.name === "Enterprise"
              ? null
              : price.parse(b.price),
            name.parse(b.name),
          ]);
        else if (a === "resolve")
          await q("update requests set done=true where id=$1", [
            id.parse(b.id),
          ]);
        else ensure(a === "read");
        if (a !== "read")
          await q(
            "insert into audit_logs(actor,action,subject) values($1,$2,$3)",
            [
              uid,
              a,
              JSON.stringify({
                id: b.id,
                state: b.state,
                plan: b.plan,
                name: b.name,
                price: b.price,
              }),
            ],
          );
        return {
          admin,
          memberships,
          platform: true,
          asOf: new Date().toISOString(),
          restaurants: await q(
            `select r.id,r.name,r.state,r.created_at,s.plan,s.paid,s.expires,s.expires>now() as valid,p.price,
              (select email from restaurant_members m join profiles u on m.user_id=u.id where m.restaurant_id=r.id and m.role='owner' limit 1) as owner,
              (select count(*)::int from orders o where o.restaurant_id=r.id) as usage_count
              from restaurants r join subscriptions s on r.id=s.restaurant_id join subscription_plans p on p.name=s.plan order by r.created_at desc,r.id`,
          ),
          activity:
            await q(`select to_char(created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') as day,count(*)::int as orders
            from orders where created_at>=now()-interval '90 days' group by 1 order by 1`),
          plans: await q(
            "select * from subscription_plans order by price nulls last,name",
          ),
          requests: await q(
            "select * from requests where not done order by created_at",
          ),
          logs: await q(
            "select a.*,u.email as actor_email from audit_logs a left join profiles u on u.id=a.actor order by a.created_at desc limit 60",
          ),
        };
      }
      const m = b.restaurant
        ? memberships.find((x) => x.id === b.restaurant)
        : memberships[0];
      if (!m) {
        ensure(a === "read");
        return { memberships, admin };
      }
      r = m.id;
      role = m.role;
      if (a === "invite") {
        await q("select set_config('app.managed',$1,true)", [r]);
        ensure(role === "owner");
        const [p] = await q("select id from profiles where email=$1", [
          z.email().parse(b.email).toLowerCase(),
        ]);
        ensure(
          p && p.id !== uid,
          "Staff must first sign in and visit their dashboard",
        );
        await q(
          "insert into restaurant_members values($1,$2,$3) on conflict(restaurant_id,user_id) do update set role=excluded.role where restaurant_members.role!='owner'",
          [
            r,
            p.id,
            z.enum(["manager", "waiter", "kitchen", "bar"]).parse(b.role),
          ],
        );
      }
      if (["owner", "manager"].includes(role))
        staff = await q(
          "select email,user_id,role from restaurant_members join profiles on profiles.id=user_id where restaurant_id=$1",
          [r],
        );
    }
    await q("select set_config('app.tenant',$1,true)", [r]);
    await q("set local role dine_app");
    const [restaurant] = await q(
      "select r.*,s.expires,s.plan,s.expires>now() as valid from restaurants r join subscriptions s on s.restaurant_id=r.id",
    );
    const online = paymentMode(r);
    const base = {
      online,
      role,
      restaurant,
      memberships,
      admin,
      session,
      table,
      local,
    };
    if (restaurant.state !== "active" || !restaurant.valid) {
      ensure(role !== "guest" && a === "read", "Restaurant unavailable");
      return { ...base, blocked: true };
    }
    const manage = ["owner", "manager"].includes(role),
      floor = manage || role === "waiter";
    const target = () => id.parse(b.id);
    switch (a) {
      case "open":
      case "read":
      case "invite":
        break;
      case "checkout":
      case "verify":
      case "simulate":
        ensure(session);
        return checkout(q, r, session, b);
      case "order":
        ensure(
          ["upi", "counter"].includes(b.method) ||
            (online && b.method === online),
        );
        ensure(session);
        ensure(b.method !== "upi" || restaurant.upi);
        if (await place(q, r, session, b)) edited = r;
        break;
      case "stock":
      case "recipe":
      case "threshold":
      case "adjust":
        ensure(uid);
        await changeStock(q, r, role, uid, b);
        edited = r;
        break;
      case "call":
        ensure(session);
        await q(
          "insert into waiter_requests(restaurant_id,session_id,kind) values($1,$2,$3)",
          [r, session, z.enum(["Bill", "Assistance"]).parse(b.kind)],
        );
        break;
      case "feedback":
        ensure(session);
        await q(
          "insert into feedback(restaurant_id,session_id,rating,message) values($1,$2,$3,$4)",
          [
            r,
            session,
            z.coerce.number().int().min(1).max(5).parse(b.rating),
            z.string().max(500).parse(b.message),
          ],
        );
        break;
      case "advance":
        await advance(
          q,
          r,
          target(),
          name.parse(b.status),
          floor,
          role,
          z.enum(["bar", "kitchen"]).optional().parse(b.station),
        );
        break;
      case "done":
        ensure(floor);
        await q("update waiter_requests set done=true where id=$1", [target()]);
        break;
      case "pay":
        ensure(floor);
        ensure(
          (
            await q(
              "insert into payments(restaurant_id,order_id,amount,confirmed_by) select restaurant_id,id,total,$2 from orders where id=$1 and method in ('counter','upi') on conflict do nothing returning id",
              [target(), uid],
            )
          ).length,
          "Already settled or missing",
        );
        break;
      case "availability":
      case "rotate":
        ensure(a === "rotate" ? manage : floor);
        await q(
          a === "rotate"
            ? "update restaurant_tables set token=gen_random_uuid() where id=$1"
            : "update restaurant_tables set available=not available where id=$1",
          [target()],
        );
        await q(
          "update table_sessions set expires=now() where table_id=$1 and expires>now()",
          [target()],
        );
        break;
      case "remove":
        ensure(role === "owner");
        await q(
          "delete from restaurant_members where user_id=$1 and role!='owner'",
          [target()],
        );
        break;
      default:
        ensure(manage);
        switch (a) {
          case "category":
            await q(
              "insert into menu_categories(restaurant_id,name) values($1,$2)",
              [r, name.parse(b.name)],
            );
            break;
          case "table":
            await q(
              "insert into restaurant_tables(restaurant_id,label) values($1,$2)",
              [r, name.parse(b.label)],
            );
            break;
          case "toggle":
            await q(
              "update menu_items set available=not available where id=$1",
              [target()],
            );
            break;
          case "item": {
            const fields = [
              name.parse(b.name),
              id.parse(b.category),
              price.min(1).parse(b.price),
              z.boolean().parse(b.veg),
              picture.parse(b.image),
              z.string().max(400).parse(b.description),
              z.enum(["bar", "kitchen"]).optional().parse(b.station) ?? null,
            ];
            if (b.id && b.station) {
              const [old] = await q(
                "select station from menu_items where id=$1 for update",
                [target()],
              );
              if (
                old?.station !== b.station &&
                (
                  await q("select 1 from recipes where item=$1 limit 1", [
                    target(),
                  ])
                ).length
              )
                throw new HttpError(
                  409,
                  "Unlink inventory before changing stations.",
                );
            }
            if (b.id)
              await q(
                "update menu_items set name=$1,category=$2,price=$3,veg=$4,image=$5,description=$6,station=coalesce($7,station) where id=$8",
                [...fields, target()],
              );
            else
              await q(
                "insert into menu_items(name,category,price,veg,image,description,station,restaurant_id) values($1,$2,$3,$4,$5,$6,coalesce($7,'kitchen'),$8)",
                [...fields, r],
              );
            break;
          }
          case "option":
            await q(
              "insert into " +
                (b.type === "variant" ? "menu_item_variants" : "add_ons") +
                "(restaurant_id,item,name,price) values($1,$2,$3,$4)",
              [r, target(), name.parse(b.name), price.parse(b.price)],
            );
            break;
          case "settings":
            await q("update restaurants set name=$1,logo=$2,upi=$3", [
              name.parse(b.name),
              picture.parse(b.logo),
              z
                .string()
                .regex(/^([\w.-]+@[\w.-]+)?$/)
                .max(100)
                .parse(b.upi),
            ]);
            break;
          default:
            throw Error("Access denied");
        }
    }
    if (!["read", "open"].includes(a))
      await q(
        "insert into audit_logs(restaurant_id,actor,action,subject) values($1,$2,$3,$4)",
        [r, session ? null : uid, a, b.id ?? b.retry ?? session],
      );
    if (manage && ["category", "item", "toggle", "option"].includes(a))
      edited = r;
    const orders = await q(
      `select o.*,t.label,p.created_at as paid,(select json_agg(l) from order_items l where order_id=o.id) as lines from orders o join table_sessions s on s.id=o.session_id join restaurant_tables t on t.id=s.table_id left join payments p on p.order_id=o.id where ${session ? "s.id=$1" : "o.status!='Served' or p.id is null or o.created_at>now()-interval '1 day'"} order by o.created_at desc`,
      session ? [session] : [],
    );
    return {
      ...base,
      orders:
        role === "bar" || role === "kitchen"
          ? orders
              .filter((o) => o[role + "_status"])
              .map((o) => {
                const lines = o.lines.filter(
                  (line: Row) => line.station === role,
                );
                return {
                  ...o,
                  lines,
                  status: o[role + "_status"],
                  total: lines.reduce(
                    (sum: number, l: Row) => sum + l.price * l.qty,
                    0,
                  ),
                };
              })
          : orders,
      ...(await inventory(q, role)),
      ...(await menuFor(
        q,
        r,
        role,
        a === "read" ? b.menuVersion : undefined,
        edited === r,
      )),
      tables: floor
        ? await q("select * from restaurant_tables order by label")
        : [],
      calls: floor
        ? await q(
            "select w.*,t.label from waiter_requests w join table_sessions s on s.id=w.session_id join restaurant_tables t on t.id=s.table_id where not done",
          )
        : [],
      staff,
      feedback: manage
        ? await q("select * from feedback order by created_at desc limit 100")
        : [],
      sales: manage
        ? await q(
            "select to_char(created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') as day,sum(amount)::int as revenue,count(*)::int as count from payments where not sandbox group by 1 order by 1",
          )
        : [],
    };
  });
  if (edited) invalidateMenu(edited);
  return result;
}
