alter table dine.orders drop constraint orders_method_check,
  add constraint orders_method_check check(method in ('counter','upi','simulation','razorpay_test','razorpay')),
  add column gateway_order text unique;
alter table dine.payments add column gateway_payment text unique,
  add column sandbox boolean not null default false;
