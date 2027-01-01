set search_path=dine,public;
alter table accounts add column cost_version smallint not null default 1,
 add column verified_at timestamptz,
 add column otp_secret text,
 add column otp_confirmed boolean not null default false,
 add column last_step bigint;
create table verifications(email text primary key,digest text not null,expires timestamptz not null,tries integer not null default 0);
create index limits_time on limits(created_at);
create index orders_created on orders(created_at);
create index verification_expiry on verifications(expires);
-- Only the locally provisioned operator is bootstrapped. All new accounts require mailbox verification.
update accounts set verified_at=now() where user_id in (select id from profiles where admin);
delete from logins where user_id in (select id from profiles where admin);
