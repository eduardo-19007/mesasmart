alter table orders add column data_source text not null default 'TEST' check (data_source in ('TEST','OPERATIONAL'));
create table order_payments (
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null unique references orders(id) on delete cascade,
 amount_cents integer not null check (amount_cents >= 0),
 method text not null check (method in ('CASH','CARD','TRANSFER')),
 reference text not null default '',
 actor_user_id uuid not null references restaurant_users(id),
 recorded_at timestamptz not null default now()
);
create index orders_restaurant_created_idx on orders (restaurant_id, created_at desc, id);
create index table_sessions_table_idx on table_sessions (table_id);
create table request_limits (bucket text primary key, attempts integer not null default 1, window_started timestamptz not null default now());
