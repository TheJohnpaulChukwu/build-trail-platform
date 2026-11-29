# Private lesson notes

Status: implementation of the next learner-save slice, following the frozen data/API specification and decisions 0002, 0004, 0005 and 0006.

Learners save exact note text through `public.save_note(command jsonb)`. The command contains schema version, mutation ID, course ID, lesson ID, expected workspace epoch, expected note revision and body. It has no version or user ID: identity comes from the authenticated provider mapping, and edition comes from the enrollment. A first save to readable content creates enrollment and a note together. It does not start the lesson or change progress/navigation/activity.

A note contains at most 50,000 Unicode code points and 200,000 UTF-8 bytes. Whitespace, line endings and Unicode normalization are preserved. NUL and unpaired surrogates are invalid because PostgreSQL cannot represent them. The TypeScript contract rejects them; direct malformed JSONB input is rejected by PostgreSQL/PostgREST before the function executes. Such transport failures do not count as authenticated semantic attempts inside the RPC.

Missing notes expect revision `0`; insertion starts at `1`, including an explicit empty note. Clearing stores an empty string and advances revision rather than deleting/recreating the record. A current-revision no-op preserves timestamps and workspace/note revisions. Stale revisions conflict, even when their text happens to match. Existing notes remain editable after withdrawal; creating a note requires a readable lesson in the pinned published edition. Existing learners never switch edition automatically.

## Transaction and privacy

The existing profile/quota/enrollment lock order, shared request/study budgets and seven-day receipt protocol apply. Note CAS is independent of progress CAS. Every changed note advances workspace revision once. Quotas charge actual row insertion and the difference in PostgreSQL `octet_length` between old and new text. The account limit remains 10 MiB; shrinking/clearing releases bytes, while clearing retains its study-record slot. An accounting underflow or revision overflow fails without partial learner writes.

Receipts contain acknowledgement metadata only: course/lesson IDs, note revision, timestamp and workspace counters. Their SHA-256 request hash binds the exact text without retaining another copy of it. Replays return the original acknowledgement and mark later epoch changes; they do not return old or current note text. Private text is read through self-only `lesson_notes` RLS. The owner has no access to other learners' notes. Browser insert/update/delete grants remain revoked, and application-account deletion cascades notes; provider unlink retains them.

## Large-body transport

The frozen specification explicitly routes note bodies through authenticated Supabase RPC rather than the bounded HTTP metadata endpoints. This slice adds no `/api/v1` note route and does not enlarge their 4 KiB body limit. Clients use the public project key and their own session token, validate with `SaveNoteCommandSchema`, call `save_note`, then validate `SaveNoteResultSchema`. SQL independently validates direct callers. `mutationId` in the command is the retry key; direct RPC does not rely on an HTTP idempotency header.

Local real Data API tests verify 200,000-byte Unicode text, 300,000-byte escaped control-character bodies and approximately 600,000-byte JSON with escaped surrogate pairs. These represent the same bounded decoded text rules. Hosted gateway/body allowance and production edge abuse controls remain staging checks; no hosted result is claimed. The SQL validator separately bounds text and the small record envelope.

No frozen specification or prior migration changes. Reflection answers, evidence, checklists, explicit navigation/resume saves and the editor UI remain later slices.
