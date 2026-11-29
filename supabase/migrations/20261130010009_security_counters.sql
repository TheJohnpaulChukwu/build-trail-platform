-- Generated from database/migrations/core/20261130010009_security_counters.sql; edit the source and run npm run db:prepare.
create table private.security_counters (
  user_id uuid not null references private.app_users(id) on delete cascade,
  action text not null check (action in ('request', 'study')),
  tokens numeric not null check (
    tokens >= 0 and tokens <= case action when 'request' then 60 else 30 end
  ),
  updated_at timestamptz not null default now(),
  primary key (user_id, action)
);
