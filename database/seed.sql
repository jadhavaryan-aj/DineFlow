set search_path=dine,public;
insert into profiles values ('11111111-1111-4111-8111-111111111111','demo@example.test',true);
insert into restaurants(id,name,state) values ('22222222-2222-4222-8222-222222222222','Masala House','active');
do $$
declare r uuid:=(select id from restaurants where name='Masala House'); c uuid;i uuid;
begin
insert into subscriptions(restaurant_id) values(r);
insert into restaurant_members values(r,'11111111-1111-4111-8111-111111111111','owner');
insert into restaurant_tables(restaurant_id,label,token) values(r,'04','33333333-3333-4333-8333-333333333333');
insert into menu_categories(restaurant_id,name) values(r,'Mains') returning id into c;
insert into menu_items(restaurant_id,category,name,description,image,price,veg) values
(r,c,'Butter Chicken','Tandoori chicken, tomato gravy and kasuri methi','/1603894584373-5ac82b2ae398.jpg',349,false) returning id into i;
insert into menu_item_variants(restaurant_id,item,name,price) values(r,i,'Extra spicy',0);
insert into add_ons(restaurant_id,item,name,price) values(r,i,'Garlic naan',65);
insert into menu_items(restaurant_id,category,name,description,image,price,veg) values
(r,c,'Chicken Thali','Chicken curry, basmati rice and dal','/1585937421612-70a008356fbe.jpg',299,false),
(r,c,'Paneer Tikka','Chargrilled cottage cheese and capsicum','/1567188040759-fb8a883dc6d8.jpg',249,true);
insert into menu_categories(restaurant_id,name) values(r,'Snacks') returning id into c;
insert into menu_items(restaurant_id,category,name,description,image,price,veg) values(r,c,'Punjabi Samosa','Crisp pastry, potato and peas','/1601050690597-df0568f70950.jpg',89,true);
insert into menu_categories(restaurant_id,name) values(r,'Drinks') returning id into c;
insert into menu_items(restaurant_id,category,name,description,image,price,veg) values(r,c,'Masala Chai','Ginger, cardamom and Assam tea','/1544787219-7f47ccb76574.jpg',69,true);
end $$;
