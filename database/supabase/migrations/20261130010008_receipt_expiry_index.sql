-- Generated from database/migrations/core/20261130010008_receipt_expiry_index.sql; edit the source and run npm run db:prepare.
create index mutation_receipts_expiry_idx on private.mutation_receipts(expires_at, user_id);
