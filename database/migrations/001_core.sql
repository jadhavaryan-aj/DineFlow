create schema dine;
set search_path=dine,public;
create table profiles(id uuid primary key,email text unique not null,admin boolean default false);
create table restaurants(id uuid primary key default gen_random_uuid(),name text not null,logo text,upi text,state text default 'pending' check(state in ('pending','active','suspended')));
create table restaurant_members(restaurant_id uuid references restaurants,user_id uuid references profiles,role text not null check(role in ('owner','manager','kitchen','waiter')),primary key(restaurant_id,user_id));
create index memberships on restaurant_members(user_id);
create table subscription_plans(name text primary key,price int check(price>=0));
insert into subscription_plans values ('Starter',599),('Growth',999),('Premium',1999),('Enterprise',null);
create table subscriptions(restaurant_id uuid primary key references restaurants,plan text references subscription_plans default 'Starter',expires timestamptz default now()+interval '30 days',paid boolean default false);
create table restaurant_tables(id uuid primary key default gen_random_uuid(),restaurant_id uuid not null references restaurants,label text not null,token uuid unique default gen_random_uuid(),available boolean default true,unique(restaurant_id,label),unique(restaurant_id,id));
create table table_sessions(id uuid primary key default gen_random_uuid(),restaurant_id uuid not null,table_id uuid not null,expires timestamptz default now()+interval '3 hours',foreign key(restaurant_id,table_id) references restaurant_tables(restaurant_id,id),unique(restaurant_id,id));
create table menu_categories(id uuid primary key default gen_random_uuid(),restaurant_id uuid not null references restaurants,name text not null,unique(restaurant_id,name),unique(restaurant_id,id));
create table menu_items(id uuid primary key default gen_random_uuid(),restaurant_id uuid not null,category uuid not null,name text not null,description text,image text,price int not null check(price between 1 and 100000),veg boolean not null,available boolean default true,foreign key(restaurant_id,category) references menu_categories(restaurant_id,id),unique(restaurant_id,id));
create table menu_item_variants(id uuid primary key default gen_random_uuid(),restaurant_id uuid not null,item uuid not null,name text not null,price int not null check(price between 0 and 100000),foreign key(restaurant_id,item) references menu_items(restaurant_id,id));
create table add_ons(like menu_item_variants including all,foreign key(restaurant_id,item) references menu_items(restaurant_id,id));
create table orders(id uuid primary key default gen_random_uuid(),restaurant_id uuid not null,session_id uuid not null,retry uuid not null,method text check(method in ('counter','upi')),notes text,total int not null check(total>0),status text default 'New' check(status in ('New','Accepted','Preparing','Ready','Served')),foreign key(restaurant_id,session_id) references table_sessions(restaurant_id,id),unique(restaurant_id,id),unique(restaurant_id,retry));
create table order_items(id uuid primary key default gen_random_uuid(),restaurant_id uuid not null,order_id uuid not null,item uuid not null,name text not null,price int not null check(price>0),qty int check(qty between 1 and 50),foreign key(restaurant_id,item) references menu_items(restaurant_id,id),foreign key(restaurant_id,order_id) references orders(restaurant_id,id));
create table order_status_history(id uuid primary key default gen_random_uuid(),restaurant_id uuid not null,order_id uuid not null,status text not null,foreign key(restaurant_id,order_id) references orders(restaurant_id,id));
create table payments(id uuid primary key default gen_random_uuid(),restaurant_id uuid not null,order_id uuid unique not null,amount int check(amount>0),confirmed_by uuid references profiles,foreign key(restaurant_id,order_id) references orders(restaurant_id,id));
create table waiter_requests(id uuid primary key default gen_random_uuid(),restaurant_id uuid not null,session_id uuid not null,kind text check(kind in ('Assistance','Bill')),done boolean default false,foreign key(restaurant_id,session_id) references table_sessions(restaurant_id,id));
create table feedback(id uuid primary key default gen_random_uuid(),restaurant_id uuid not null,session_id uuid not null,rating int check(rating between 1 and 5),message text,foreign key(restaurant_id,session_id) references table_sessions(restaurant_id,id));
create table audit_logs(id uuid primary key default gen_random_uuid(),restaurant_id uuid references restaurants,actor uuid references profiles,action text,subject text);
create table requests(id uuid primary key default gen_random_uuid(),email text,message text,done boolean default false);
create table limits(key text primary key,hits int);
do $$
declare t text;
begin
 for t in select tablename from pg_tables where schemaname='dine' loop
 execute format('alter table dine.%I add created_at timestamptz not null default now(), enable row level security',t);
 if t not in ('profiles','restaurants','limits','requests','subscription_plans') then
 execute format('create policy scoped on dine.%I to dine_app using(restaurant_id=nullif(current_setting(''app.tenant'',true),'''')::uuid)',t);
 execute format('create index on dine.%I(restaurant_id,created_at)',t);
 end if;
 end loop;
end $$;
create policy scoped on restaurants to dine_app using(id=nullif(current_setting('app.tenant',true),'')::uuid);
grant usage on schema dine to dine_app;
grant select,insert,update,delete on all tables in schema dine to dine_app;
revoke all on profiles,limits,requests,subscription_plans from dine_app;
revoke update,delete on audit_logs,payments,order_status_history from dine_app;
create index lines on order_items(order_id);
create index sessions on table_sessions(table_id);
create index tickets on orders(session_id);
