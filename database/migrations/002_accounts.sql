set search_path=dine,public;
create table accounts(user_id uuid primary key references profiles on delete cascade, salt text not null, digest text not null);
create table logins(token_hash text primary key,user_id uuid not null references accounts on delete cascade, expires timestamptz not null default now()+interval '12 hours');
create index login_expiry on logins(expires);
create table photos(id uuid primary key default gen_random_uuid(),restaurant_id uuid not null references restaurants,content bytea not null);
revoke all on accounts,logins,photos from public,dine_app;
