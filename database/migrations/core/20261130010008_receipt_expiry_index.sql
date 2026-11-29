create index mutation_receipts_expiry_idx on private.mutation_receipts(expires_at, user_id);
