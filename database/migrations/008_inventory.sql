set search_path=dine,public;
create table stock (
 id uuid primary key default gen_random_uuid(),
 restaurant_id uuid not null references restaurants,
 station text not null check(station in ('kitchen','bar')),
 name text not null, unit text not null check(unit in ('portion','bottle','piece','g','ml')),
 balance integer not null check(balance between 0 and 1000000000),
 threshold integer not null check(threshold between 0 and 1000000000),
 unique(restaurant_id,id)
);
create unique index stock_name on stock(restaurant_id,station,lower(name));
create table recipes (
 restaurant_id uuid not null, item uuid not null, stock_id uuid not null,
 amount integer not null check(amount between 0 and 1000000),
 options jsonb not null default '{}' check(jsonb_typeof(options)='object'),
 primary key(restaurant_id,item,stock_id),
 foreign key(restaurant_id,item) references menu_items(restaurant_id,id),
 foreign key(restaurant_id,stock_id) references stock(restaurant_id,id)
);
create index stock_links on recipes(restaurant_id,stock_id);
create table stock_moves (
 id bigint generated always as identity primary key,
 restaurant_id uuid not null, stock_id uuid not null, actor uuid references profiles,
 order_id uuid, retry uuid, kind text not null check(kind in ('Opening','Delivery','Waste','Count','Order')),
 delta integer not null, balance integer not null check(balance>=0),
 note text not null default '', created_at timestamptz not null default now(),
 unique(restaurant_id,stock_id,order_id), unique(restaurant_id,retry),
 foreign key(restaurant_id,stock_id) references stock(restaurant_id,id),
 foreign key(restaurant_id,order_id) references orders(restaurant_id,id)
);
create index moves_recent on stock_moves(restaurant_id,id desc);
do $$ declare t text;
begin
 foreach t in array array['stock','recipes','stock_moves'] loop
 execute format('alter table dine.%I enable row level security',t);
 execute format('create policy scoped on dine.%I to dine_app using (restaurant_id=nullif(current_setting(''app.tenant'',true),'''')::uuid)',t);
 end loop;
end $$;
grant select,insert on stock,recipes,stock_moves to dine_app;
grant update(balance,threshold) on stock to dine_app;
grant update(amount,options),delete on recipes to dine_app;
