-- Generated from database/migrations/core/20261130010007_mutation_receipts.sql; edit the source and run npm run db:prepare.
create table private.mutation_receipts (
  user_id uuid not null references private.app_users(id) on delete cascade,
  mutation_id uuid not null,
  operation text not null check (char_length(operation) between 1 and 80),
  request_hash text not null check (request_hash ~ '^[0-9a-f]{64}$'),
  result jsonb not null check (
    jsonb_typeof(result) = 'object'
    and (result -> 'ok' = 'true'::jsonb) is true
    and private.bounded_json(result, 4096, 12, 256)
    and not result ? 'requestId'
  ),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '168 hours'),
  primary key (user_id, mutation_id),
  check (expires_at = created_at + interval '168 hours')
);
