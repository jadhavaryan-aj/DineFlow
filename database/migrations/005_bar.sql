set search_path=dine,public;
alter table restaurant_members drop constraint restaurant_members_role_check,
  add constraint restaurant_members_role_check check(role in ('owner','manager','kitchen','bar','waiter'));
alter table menu_items add column station text not null default 'kitchen' check(station in ('kitchen','bar'));
alter table order_items add column station text not null default 'kitchen' check(station in ('kitchen','bar'));
alter table orders add column kitchen_status text default 'New' check(kitchen_status in ('New','Accepted','Preparing','Ready','Served')),
 add column bar_status text check(bar_status in ('New','Accepted','Preparing','Ready','Served'));
update orders set kitchen_status=status;
alter table orders add constraint has_station check(kitchen_status is not null or bar_status is not null);
