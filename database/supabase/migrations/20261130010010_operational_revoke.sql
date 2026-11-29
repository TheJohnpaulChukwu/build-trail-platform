-- Generated from database/migrations/core/20261130010010_operational_revoke.sql; edit the source and run npm run db:prepare.
revoke all on private.mutation_receipts, private.security_counters from public, buildtrail_reader, buildtrail_user;
