-- Run once in a transaction as dine_owner with app.demo_restaurant set to the demo UUID.
-- These illustrative quantities are opening balances, independent of earlier orders.
set local search_path=dine,public;
do $$
declare
 r uuid:=current_setting('app.demo_restaurant')::uuid;
 i record; s uuid; u text; n integer; alert integer; used integer; opts jsonb;
begin
 if not exists(select 1 from restaurants where id=r and name='Juniper Social')
    or exists(select 1 from stock where restaurant_id=r)
    or (select count(*) from menu_items where restaurant_id=r)<>60 then
   raise exception 'Expected the original 60-item Juniper Social demo with no stock';
 end if;
 for i in select m.id,m.name,m.station,c.name as category,v.id as large from menu_items m
   join menu_categories c on c.id=m.category
   left join menu_item_variants v on v.item=m.id and v.name='60 ml pour'
   where m.restaurant_id=r loop
  opts:='{}';used:=1;
  if i.large is not null and i.station='bar' then
    u:='ml';n:=750;alert:=150;used:=30;opts:=jsonb_build_object(i.large::text,60);
  elsif i.category='Beer' and i.station='bar' then
    u:='bottle';n:=24;alert:=6;
  else
    u:='portion';n:=30;alert:=5;
  end if;
  insert into stock(restaurant_id,station,name,unit,balance,threshold)
    values(r,i.station,i.name,u,n,alert) returning id into s;
  insert into recipes(restaurant_id,item,stock_id,amount,options) values(r,i.id,s,used,opts);
  insert into stock_moves(restaurant_id,stock_id,kind,delta,balance,note)
    values(r,s,'Opening',n,n,'Demo opening balance');
 end loop;
 if (select count(*) from stock where restaurant_id=r and unit='ml')<>15
   or (select count(*) from stock where restaurant_id=r and unit='bottle')<>5 then
   raise exception 'Check demo drink variants and beer categories';
 end if;
end $$;
