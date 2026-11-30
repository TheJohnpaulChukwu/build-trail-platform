import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { cli, localEnvironment, localDatabaseContainer } from "./supabase.mjs";

// Synthetic fixtures only. Never invoke this concurrently with resets/other DB suites.
const status = cli(["status", "-o", "json"]);
if (status.status !== 0) throw new Error("Local Supabase must be running");
const database = new URL(JSON.parse(status.stdout).DB_URL);
if (!["127.0.0.1", "localhost", "[::1]"].includes(database.hostname))
  throw new Error("Concurrency tests require a loopback database");
const env = localEnvironment();
for (const key of ["DOCKER_HOST", "CONTAINER_HOST"])
  if (env[key] && !env[key].startsWith("unix://"))
    throw new Error("Concurrency tests require a local container socket");
if (env.DOCKER_CONTEXT && env.DOCKER_CONTEXT !== "default")
  throw new Error("Concurrency tests refuse an alternate Docker context");
const engine = env.DOCKER_HOST?.includes("/podman/") ? "podman" : "docker";
const sessions = [];
const prefix = `bt-start-${randomUUID()}`;

function session(suffix) {
  const name = `${prefix}-${suffix}`;
  assert.ok(
    Buffer.byteLength(name, "utf8") <= 63,
    "PostgreSQL application name must not be truncated",
  );
  const child = spawn(
    engine,
    [
      "exec",
      "-i",
      "-e",
      `PGAPPNAME=${name}`,
      localDatabaseContainer(),
      "psql",
      "-X",
      "-q",
      "-A",
      "-t",
      "-v",
      "ON_ERROR_STOP=1",
      "-v",
      "VERBOSITY=verbose",
      "-U",
      "postgres",
      "-d",
      "postgres",
    ],
    { env, stdio: ["pipe", "pipe", "pipe"] },
  );
  let pending;
  let buffer = "";
  let stderr = "";
  let stopped = false;
  child.stderr.setEncoding("utf8").on("data", (value) => {
    stderr += value;
  });
  child.stdout.setEncoding("utf8").on("data", (value) => {
    buffer += value;
    let end;
    while ((end = buffer.indexOf("\n")) !== -1) {
      const line = buffer.slice(0, end).replace(/\r$/, "");
      buffer = buffer.slice(end + 1);
      if (!pending) continue;
      if (line === pending.marker) {
        const finished = pending;
        pending = undefined;
        finished.resolve(finished.lines.join("\n").trim());
      } else pending.lines.push(line);
    }
  });
  const closed = new Promise((resolve) => {
    child.once("error", (error) => {
      stopped = true;
      pending?.reject(error);
      pending = undefined;
      resolve();
    });
    child.once("close", (code) => {
      stopped = true;
      pending?.reject(
        new Error(`SQL session ${suffix} exited ${code}: ${stderr}`),
      );
      pending = undefined;
      resolve();
    });
  });
  const value = {
    name,
    send(sql) {
      if (stopped || pending)
        throw new Error("SQL session unavailable or busy");
      const marker = `done_${randomUUID().replaceAll("-", "")}`;
      return new Promise((resolve, reject) => {
        pending = { marker, resolve, reject, lines: [] };
        child.stdin.write(`${sql}\n\\echo ${marker}\n`);
      });
    },
    async close() {
      if (!stopped) child.stdin.end();
      await closed;
    },
  };
  sessions.push(value);
  return value;
}

// Poll actual PostgreSQL wait/lock state; elapsed time alone never proves blocking.
async function observeBlocked(observer, waiter, blockers, operation) {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    assert.equal(
      operation.settled,
      false,
      "Contending operation finished without waiting for the parent lock",
    );
    const blocked = await observer.send(`select exists(
      select 1 from pg_stat_activity w join pg_stat_activity b
        on b.pid=any(pg_blocking_pids(w.pid))
      where w.application_name='${waiter.name}' and b.application_name in (${blockers.map((blocker) => `'${blocker.name}'`).join(",")})
        and w.wait_event_type='Lock' and w.state='active');`);
    if (blocked === "t") return;
    await delay(25);
  }
  throw new Error("Did not observe the expected parent-lock dependency");
}
function track(promise) {
  const operation = { settled: false, result: undefined };
  operation.result = promise.then(
    (value) => {
      operation.settled = true;
      return { value };
    },
    (error) => {
      operation.settled = true;
      return { error };
    },
  );
  return operation;
}
async function initialize(connection) {
  await connection.send(
    "set statement_timeout='25s'; set idle_in_transaction_session_timeout='40s';",
  );
}

const ids = {
  course: randomUUID(),
  lesson: randomUUID(),
  secondLesson: randomUUID(),
  reflection: randomUUID(),
  checklist: randomUUID(),
  secondChecklist: randomUUID(),
  thirdChecklist: randomUUID(),
  milestone: randomUUID(),
  version: randomUUID(),
  subject: randomUUID(),
  deletingSubject: randomUUID(),
};
const slug = `start-concurrency-${ids.course}`;
let observer;
let fixtureCreated = false;
let appId;
let deletingAppId;
let issuer;
function startSql(
  actorSubject,
  mutationId,
  operation = "start_lesson",
  expectedRevision = "0",
  body = "note",
  lessonId = ids.lesson,
  itemId = ids.checklist,
) {
  let command = JSON.stringify({
    schemaVersion: 1,
    mutationId,
    courseId: ids.course,
    expectedWorkspaceEpoch: "0",
    ...(![
      "set_review_flag",
      "save_note",
      "save_reflection",
      "save_evidence",
      "set_checklist",
    ].includes(operation)
      ? { versionId: ids.version }
      : {}),
    ...(operation === "set_lesson_status"
      ? { status: "completed", expectedRevision }
      : {}),
    ...(operation === "set_review_flag"
      ? { needsReview: true, expectedRevision }
      : {}),
    ...(["save_note", "save_evidence"].includes(operation)
      ? { body, expectedRevision }
      : {}),
    ...(operation === "save_reflection"
      ? { body, expectedRevision, itemId: ids.reflection }
      : {}),
    ...(operation === "set_checklist"
      ? { checked: body === "true", expectedRevision, itemId }
      : {}),
    ...(operation === "touch_resume" ? { sectionId: null } : {}),
    ...(operation === "save_navigation"
      ? {
          expandedMilestoneIds: body === "empty" ? [] : [ids.milestone],
          expectedNavigationRevision: expectedRevision,
        }
      : { lessonId }),
  });
  if (operation === "save_preferences") {
    command = JSON.stringify({
      schemaVersion: 1,
      mutationId,
      expectedRevision,
      patch: { theme: body === "light" ? "light" : "dark" },
    });
  } else if (operation === "save_profile_name") {
    command = JSON.stringify({
      schemaVersion: 1,
      mutationId,
      displayName: body,
    });
  }
  const claims = JSON.stringify({
    iss: issuer,
    sub: actorSubject,
    role: "authenticated",
  });
  return `begin; set local role authenticated;
    select set_config('request.jwt.claims','${claims}',true) is not null;
    select public.${operation}('${command}'::jsonb)::text;
    commit;`;
}
function acknowledgement(operation) {
  if (operation.error) throw operation.error;
  // set_config emits one boolean before the RPC acknowledgement.
  const result = JSON.parse(
    operation.value.split("\n").find((line) => line.startsWith("{")),
  );
  return result;
}
try {
  observer = session("observer");
  await initialize(observer);
  issuer = await observer.send(
    "select issuer from private.supabase_auth_config where singleton;",
  );
  assert.ok(
    issuer.startsWith("http://"),
    "Local trusted issuer must be configured",
  );
  await observer.send(`begin;
    insert into auth.users(id,email) values('${ids.subject}','${ids.subject}@example.test'),('${ids.deletingSubject}','${ids.deletingSubject}@example.test');
    insert into public.courses(id,slug) values('${ids.course}','${slug}');
    insert into public.course_routes(slug,course_id,is_canonical) values('${slug}','${ids.course}',true);
    insert into public.lesson_identities(course_id,lesson_id) values('${ids.course}','${ids.lesson}');
    insert into public.lesson_routes(course_id,slug,lesson_id) values('${ids.course}','lesson','${ids.lesson}');
    insert into public.course_versions(id,course_id,version_label,source_hash,manifest_hash,title,summary,language)
      values('${ids.version}','${ids.course}','1.0.0',repeat('a',64),repeat('b',64),'Fixture','Fixture','python');
    insert into public.milestone_versions(version_id,course_id,milestone_id,title,position)
      values('${ids.version}','${ids.course}','${ids.milestone}','Milestone',0);
    insert into public.lesson_versions(version_id,course_id,lesson_id,milestone_id,slug,title,position,required,body_markdown,content_hash,section_mapping,canonical_ast,ast_hash)
      values('${ids.version}','${ids.course}','${ids.lesson}','${ids.milestone}','lesson','Fixture',0,true,'Fixture',repeat('c',64),'[]',
        '{"schemaVersion":1,"blocks":[]}',repeat('d',64));
    insert into public.lesson_identities(course_id,lesson_id) values('${ids.course}','${ids.secondLesson}');
    insert into public.lesson_routes(course_id,slug,lesson_id) values('${ids.course}','lesson-two','${ids.secondLesson}');
    insert into public.lesson_versions(version_id,course_id,lesson_id,milestone_id,slug,title,position,required,body_markdown,content_hash,section_mapping,canonical_ast,ast_hash)
      select version_id,course_id,'${ids.secondLesson}',milestone_id,'lesson-two',title,1,required,body_markdown,content_hash,section_mapping,canonical_ast,ast_hash
      from public.lesson_versions where course_id='${ids.course}';
    insert into public.item_identities(course_id,lesson_id,item_id,kind)
      values('${ids.course}','${ids.lesson}','${ids.reflection}','reflection');
    insert into public.item_versions(version_id,course_id,lesson_id,item_id,kind,label,position)
      values('${ids.version}','${ids.course}','${ids.lesson}','${ids.reflection}','reflection','Synthetic reflection',0);
    insert into public.item_identities(course_id,lesson_id,item_id,kind) values
      ('${ids.course}','${ids.lesson}','${ids.checklist}','checklist'),
      ('${ids.course}','${ids.lesson}','${ids.secondChecklist}','checklist'),
      ('${ids.course}','${ids.lesson}','${ids.thirdChecklist}','checklist');
    insert into public.item_versions(version_id,course_id,lesson_id,item_id,kind,label,position)
      select '${ids.version}','${ids.course}','${ids.lesson}',item_id,'checklist','Synthetic checklist',position
      from (values ('${ids.checklist}'::uuid,0),('${ids.secondChecklist}'::uuid,1),('${ids.thirdChecklist}'::uuid,2)) i(item_id,position);
    update public.course_versions set state='ready' where id='${ids.version}';
    update public.course_versions set state='published',published_at=now() where id='${ids.version}';
    update public.courses set active_version_id='${ids.version}' where id='${ids.course}'; commit;`);
  fixtureCreated = true;
  appId = await observer.send(
    `select user_id from private.auth_identities where provider='supabase' and subject='${ids.subject}';`,
  );
  deletingAppId = await observer.send(
    `select user_id from private.auth_identities where provider='supabase' and subject='${ids.deletingSubject}';`,
  );
  const holder = session("quota-holder");
  const first = session("first-start");
  const second = session("second-start");
  await Promise.all([holder, first, second].map(initialize));
  for (let round = 1; round <= 3; round++) {
    await holder.send(
      `begin; select user_id from private.user_quotas where user_id='${appId}' for update;`,
    );
    const mutationId = randomUUID();
    const firstStart = track(first.send(startSql(ids.subject, mutationId)));
    await observeBlocked(observer, first, [holder], firstStart);
    const secondStart = track(second.send(startSql(ids.subject, mutationId)));
    await observeBlocked(observer, second, [holder, first], secondStart);
    await holder.send("commit;");
    const results = [
      acknowledgement(await firstStart.result),
      acknowledgement(await secondStart.result),
    ];
    assert.equal(
      results.filter((result) => result.ok && !result.replayed).length,
      1,
    );
    assert.equal(
      results.filter((result) => result.ok && result.replayed).length,
      1,
    );
    assert.ok(
      results.every(
        (result) => result.data.workspaceRevision === String(round),
      ),
    );
    assert.equal(
      await observer.send(
        `select enrollment_count||':'||study_record_count from private.user_quotas where user_id='${appId}';`,
      ),
      "1:1",
    );
  }
  // Independent keys also wait on the same account quota lock and both commit in order.
  await holder.send(
    `begin; select user_id from private.user_quotas where user_id='${appId}' for update;`,
  );
  const distinctFirst = track(first.send(startSql(ids.subject, randomUUID())));
  await observeBlocked(observer, first, [holder], distinctFirst);
  const distinctSecond = track(
    second.send(startSql(ids.subject, randomUUID())),
  );
  await observeBlocked(observer, second, [holder, first], distinctSecond);
  await holder.send("commit;");
  const distinct = [
    acknowledgement(await distinctFirst.result),
    acknowledgement(await distinctSecond.result),
  ];
  assert.ok(
    distinct.every(
      (result) => result.ok && !result.replayed && result.data.revision === "1",
    ),
  );
  assert.deepEqual(
    distinct.map((result) => result.data.workspaceRevision).sort(),
    ["4", "5"],
  );
  assert.equal(
    await observer.send(
      `select count(*) from private.mutation_receipts where user_id='${appId}';`,
    ),
    "5",
  );
  assert.equal(
    await observer.send(
      `select count(*) from public.lesson_progress where user_id='${appId}';`,
    ),
    "1",
  );

  // Both progress operations contend with starts and each other on the account lock.
  for (let round = 0; round < 3; round++) {
    const revision = await observer.send(
      `select revision from public.lesson_progress where user_id='${appId}';`,
    );
    // Ensure both contenders represent a change, regardless of the previous winner.
    await observer.send(
      `update public.lesson_progress set status='in_progress',completed_at=null,completed_version_id=null,needs_review=false where user_id='${appId}';`,
    );
    await holder.send(
      `begin; select user_id from private.user_quotas where user_id='${appId}' for update;`,
    );
    const statusEdit = track(
      first.send(
        startSql(ids.subject, randomUUID(), "set_lesson_status", revision),
      ),
    );
    await observeBlocked(observer, first, [holder], statusEdit);
    const reviewEdit = track(
      second.send(
        startSql(ids.subject, randomUUID(), "set_review_flag", revision),
      ),
    );
    await observeBlocked(observer, second, [holder, first], reviewEdit);
    await holder.send("commit;");
    const results = [
      acknowledgement(await statusEdit.result),
      acknowledgement(await reviewEdit.result),
    ];
    assert.equal(results.filter((result) => result.ok).length, 1);
    assert.equal(results.find((result) => !result.ok).error.code, "CONFLICT");
  }

  // An edit and a start use the same receipt namespace and cannot both apply one key.
  await holder.send(
    `begin; select user_id from private.user_quotas where user_id='${appId}' for update;`,
  );
  const sharedId = randomUUID();
  const currentRevision = await observer.send(
    `select revision from public.lesson_progress where user_id='${appId}';`,
  );
  const pendingStart = track(first.send(startSql(ids.subject, sharedId)));
  await observeBlocked(observer, first, [holder], pendingStart);
  const pendingEdit = track(
    second.send(
      startSql(ids.subject, sharedId, "set_review_flag", currentRevision),
    ),
  );
  await observeBlocked(observer, second, [holder, first], pendingEdit);
  await holder.send("commit;");
  const sharedResults = [
    acknowledgement(await pendingStart.result),
    acknowledgement(await pendingEdit.result),
  ];
  assert.equal(sharedResults.filter((result) => result.ok).length, 1);
  assert.equal(
    sharedResults.find((result) => !result.ok).error.code,
    "IDEMPOTENCY_MISMATCH",
  );

  // Distinct note records share the aggregate byte budget under the same quota lock.
  await observer.send(
    `update private.user_quotas set text_bytes=10485757 where user_id='${appId}';`,
  );
  await holder.send(
    `begin; select user_id from private.user_quotas where user_id='${appId}' for update;`,
  );
  const firstNote = track(
    first.send(startSql(ids.subject, randomUUID(), "save_note", "0", "abc")),
  );
  await observeBlocked(observer, first, [holder], firstNote);
  const secondNote = track(
    second.send(
      startSql(
        ids.subject,
        randomUUID(),
        "save_note",
        "0",
        "xyz",
        ids.secondLesson,
      ),
    ),
  );
  await observeBlocked(observer, second, [holder, first], secondNote);
  await holder.send("commit;");
  const noteResults = [
    acknowledgement(await firstNote.result),
    acknowledgement(await secondNote.result),
  ];
  assert.equal(noteResults.filter((r) => r.ok).length, 1);
  assert.equal(noteResults.find((r) => !r.ok).error.code, "QUOTA_EXCEEDED");
  assert.equal(
    await observer.send(
      `select text_bytes from private.user_quotas where user_id='${appId}';`,
    ),
    "10485760",
  );
  assert.equal(
    await observer.send(
      `select count(*) from public.lesson_notes where user_id='${appId}';`,
    ),
    "1",
  );

  // Contending edits to the same note cannot overwrite the first committed revision.
  const savedLesson = await observer.send(
    `select lesson_id from public.lesson_notes where user_id='${appId}';`,
  );
  await holder.send(
    `begin; select user_id from private.user_quotas where user_id='${appId}' for update;`,
  );
  const editOne = track(
    first.send(
      startSql(ids.subject, randomUUID(), "save_note", "1", "a", savedLesson),
    ),
  );
  await observeBlocked(observer, first, [holder], editOne);
  const editTwo = track(
    second.send(
      startSql(ids.subject, randomUUID(), "save_note", "1", "b", savedLesson),
    ),
  );
  await observeBlocked(observer, second, [holder, first], editTwo);
  await holder.send("commit;");
  const noteEdits = [
    acknowledgement(await editOne.result),
    acknowledgement(await editTwo.result),
  ];
  assert.equal(noteEdits.filter((r) => r.ok).length, 1);
  assert.equal(noteEdits.find((r) => !r.ok).error.code, "CONFLICT");
  assert.equal(
    await observer.send(
      `select text_bytes from private.user_quotas where user_id='${appId}';`,
    ),
    "10485758",
  );

  // Note and reflection inserts compete for the same remaining account bytes.
  const emptyLesson =
    savedLesson === ids.lesson ? ids.secondLesson : ids.lesson;
  await observer.send(
    `update private.user_quotas set text_bytes=10485757 where user_id='${appId}';`,
  );
  await holder.send(
    `begin; select user_id from private.user_quotas where user_id='${appId}' for update;`,
  );
  const mixedNote = track(
    first.send(
      startSql(ids.subject, randomUUID(), "save_note", "0", "abc", emptyLesson),
    ),
  );
  await observeBlocked(observer, first, [holder], mixedNote);
  const mixedReflection = track(
    second.send(
      startSql(ids.subject, randomUUID(), "save_reflection", "0", "xyz"),
    ),
  );
  await observeBlocked(observer, second, [holder, first], mixedReflection);
  await holder.send("commit;");
  const mixedResults = [
    acknowledgement(await mixedNote.result),
    acknowledgement(await mixedReflection.result),
  ];
  assert.equal(mixedResults.filter((r) => r.ok).length, 1);
  assert.equal(mixedResults.find((r) => !r.ok).error.code, "QUOTA_EXCEEDED");
  assert.equal(
    await observer.send(
      `select text_bytes from private.user_quotas where user_id='${appId}';`,
    ),
    "10485760",
  );

  // Ensure an answer exists, then observe same-prompt CAS under contention.
  await observer.send(
    `update private.user_quotas set text_bytes=100 where user_id='${appId}';`,
  );
  const reflectionCount = await observer.send(
    `select count(*) from public.reflection_answers where user_id='${appId}';`,
  );
  if (reflectionCount === "0") {
    const inserted = await first.send(
      startSql(ids.subject, randomUUID(), "save_reflection", "0", "xyz"),
    );
    assert.equal(acknowledgement({ value: inserted }).ok, true);
  }
  await holder.send(
    `begin; select user_id from private.user_quotas where user_id='${appId}' for update;`,
  );
  const reflectionOne = track(
    first.send(
      startSql(ids.subject, randomUUID(), "save_reflection", "1", "a"),
    ),
  );
  await observeBlocked(observer, first, [holder], reflectionOne);
  const reflectionTwo = track(
    second.send(
      startSql(ids.subject, randomUUID(), "save_reflection", "1", "b"),
    ),
  );
  await observeBlocked(observer, second, [holder, first], reflectionTwo);
  await holder.send("commit;");
  const reflectionEdits = [
    acknowledgement(await reflectionOne.result),
    acknowledgement(await reflectionTwo.result),
  ];
  assert.equal(reflectionEdits.filter((r) => r.ok).length, 1);
  assert.equal(reflectionEdits.find((r) => !r.ok).error.code, "CONFLICT");
  assert.equal(
    await observer.send(
      `select revision from public.reflection_answers where user_id='${appId}';`,
    ),
    "2",
  );

  // Evidence and reflection edits must share the same aggregate text budget.
  await observer.send(
    `update private.user_quotas set text_bytes=10485757 where user_id='${appId}';`,
  );
  await holder.send(
    `begin; select user_id from private.user_quotas where user_id='${appId}' for update;`,
  );
  const evidenceInsert = track(
    first.send(
      startSql(ids.subject, randomUUID(), "save_evidence", "0", "abc"),
    ),
  );
  await observeBlocked(observer, first, [holder], evidenceInsert);
  const reflectionGrow = track(
    second.send(
      startSql(ids.subject, randomUUID(), "save_reflection", "2", "abcd"),
    ),
  );
  await observeBlocked(observer, second, [holder, first], reflectionGrow);
  await holder.send("commit;");
  const evidenceQuotaResults = [
    acknowledgement(await evidenceInsert.result),
    acknowledgement(await reflectionGrow.result),
  ];
  assert.equal(evidenceQuotaResults.filter((r) => r.ok).length, 1);
  assert.equal(
    evidenceQuotaResults.find((r) => !r.ok).error.code,
    "QUOTA_EXCEEDED",
  );
  assert.equal(
    await observer.send(
      `select text_bytes from private.user_quotas where user_id='${appId}';`,
    ),
    "10485760",
  );

  // Ensure evidence exists before observing same-record compare-and-swap contention.
  await observer.send(
    `update private.user_quotas set text_bytes=100 where user_id='${appId}';`,
  );
  const evidenceCount = await observer.send(
    `select count(*) from public.lesson_evidence where user_id='${appId}';`,
  );
  if (evidenceCount === "0") {
    const inserted = await first.send(
      startSql(ids.subject, randomUUID(), "save_evidence", "0", "abc"),
    );
    assert.equal(acknowledgement({ value: inserted }).ok, true);
  }
  await holder.send(
    `begin; select user_id from private.user_quotas where user_id='${appId}' for update;`,
  );
  const evidenceOne = track(
    first.send(startSql(ids.subject, randomUUID(), "save_evidence", "1", "a")),
  );
  await observeBlocked(observer, first, [holder], evidenceOne);
  const evidenceTwo = track(
    second.send(startSql(ids.subject, randomUUID(), "save_evidence", "1", "b")),
  );
  await observeBlocked(observer, second, [holder, first], evidenceTwo);
  await holder.send("commit;");
  const evidenceEdits = [
    acknowledgement(await evidenceOne.result),
    acknowledgement(await evidenceTwo.result),
  ];
  assert.equal(evidenceEdits.filter((r) => r.ok).length, 1);
  assert.equal(evidenceEdits.find((r) => !r.ok).error.code, "CONFLICT");
  assert.equal(
    await observer.send(
      `select revision from public.lesson_evidence where user_id='${appId}';`,
    ),
    "2",
  );

  // Start a fresh budget for this synthetic scenario group; rate limits have separate integration coverage.
  await observer.send(
    `delete from private.security_counters where user_id='${appId}';`,
  );
  // Independent checklist items serialize accounting but both keep their own values.
  await holder.send(
    `begin; select user_id from private.user_quotas where user_id='${appId}' for update;`,
  );
  const checklistOne = track(
    first.send(
      startSql(ids.subject, randomUUID(), "set_checklist", "0", "true"),
    ),
  );
  await observeBlocked(observer, first, [holder], checklistOne);
  const checklistTwo = track(
    second.send(
      startSql(
        ids.subject,
        randomUUID(),
        "set_checklist",
        "0",
        "false",
        ids.lesson,
        ids.secondChecklist,
      ),
    ),
  );
  await observeBlocked(observer, second, [holder, first], checklistTwo);
  await holder.send("commit;");
  const checklistResults = [
    acknowledgement(await checklistOne.result),
    acknowledgement(await checklistTwo.result),
  ];
  assert.ok(checklistResults.every((r) => r.ok && r.data.revision === "1"));
  assert.deepEqual(
    checklistResults.map((r) => r.data.checked),
    [true, false],
  );

  // Two changed saves against one item revision cannot overwrite each other.
  await holder.send(
    `begin; select user_id from private.user_quotas where user_id='${appId}' for update;`,
  );
  const checklistEditOne = track(
    first.send(
      startSql(ids.subject, randomUUID(), "set_checklist", "1", "false"),
    ),
  );
  await observeBlocked(observer, first, [holder], checklistEditOne);
  const checklistEditTwo = track(
    second.send(
      startSql(ids.subject, randomUUID(), "set_checklist", "1", "false"),
    ),
  );
  await observeBlocked(observer, second, [holder, first], checklistEditTwo);
  await holder.send("commit;");
  const checklistEdits = [
    acknowledgement(await checklistEditOne.result),
    acknowledgement(await checklistEditTwo.result),
  ];
  assert.equal(checklistEdits.filter((r) => r.ok).length, 1);
  assert.equal(checklistEdits.find((r) => !r.ok).error.code, "CONFLICT");

  // A new checklist and evidence row compete for the final study-record slot.
  await observer.send(
    `update private.user_quotas set study_record_count=9999 where user_id='${appId}';`,
  );
  await holder.send(
    `begin; select user_id from private.user_quotas where user_id='${appId}' for update;`,
  );
  const checklistInsert = track(
    first.send(
      startSql(
        ids.subject,
        randomUUID(),
        "set_checklist",
        "0",
        "false",
        ids.lesson,
        ids.thirdChecklist,
      ),
    ),
  );
  await observeBlocked(observer, first, [holder], checklistInsert);
  const otherEvidence = track(
    second.send(
      startSql(
        ids.subject,
        randomUUID(),
        "save_evidence",
        "0",
        "abc",
        ids.secondLesson,
      ),
    ),
  );
  await observeBlocked(observer, second, [holder, first], otherEvidence);
  await holder.send("commit;");
  const recordQuotaResults = [
    acknowledgement(await checklistInsert.result),
    acknowledgement(await otherEvidence.result),
  ];
  assert.equal(recordQuotaResults.filter((r) => r.ok).length, 1);
  assert.equal(
    recordQuotaResults.find((r) => !r.ok).error.code,
    "QUOTA_EXCEEDED",
  );
  assert.equal(
    await observer.send(
      `select study_record_count from private.user_quotas where user_id='${appId}';`,
    ),
    "10000",
  );

  // Resume and expanded groups share accounting locks without overwriting each other.
  await observer.send(
    `delete from private.security_counters where user_id='${appId}';`,
  );
  await holder.send(
    `begin; select user_id from private.user_quotas where user_id='${appId}' for update;`,
  );
  const resumeWrite = track(
    first.send(
      startSql(
        ids.subject,
        randomUUID(),
        "touch_resume",
        "0",
        "",
        ids.secondLesson,
      ),
    ),
  );
  await observeBlocked(observer, first, [holder], resumeWrite);
  const navigationWrite = track(
    second.send(startSql(ids.subject, randomUUID(), "save_navigation")),
  );
  await observeBlocked(observer, second, [holder, first], navigationWrite);
  await holder.send("commit;");
  assert.equal(acknowledgement(await resumeWrite.result).ok, true);
  assert.equal(acknowledgement(await navigationWrite.result).ok, true);
  assert.equal(
    await observer.send(
      `select last_lesson_id='${ids.secondLesson}' and expanded_milestone_ids=array['${ids.milestone}'::uuid] from public.enrollments where user_id='${appId}';`,
    ),
    "t",
  );

  // Both sessions edit the same changed navigation revision; only one can win.
  await holder.send(
    `begin; select user_id from private.user_quotas where user_id='${appId}' for update;`,
  );
  const navOne = track(
    first.send(
      startSql(ids.subject, randomUUID(), "save_navigation", "1", "empty"),
    ),
  );
  await observeBlocked(observer, first, [holder], navOne);
  const navTwo = track(
    second.send(
      startSql(ids.subject, randomUUID(), "save_navigation", "1", "empty"),
    ),
  );
  await observeBlocked(observer, second, [holder, first], navTwo);
  await holder.send("commit;");
  const navResults = [
    acknowledgement(await navOne.result),
    acknowledgement(await navTwo.result),
  ];
  assert.equal(navResults.filter((r) => r.ok).length, 1);
  assert.equal(navResults.find((r) => !r.ok).error.code, "CONFLICT");

  // Resume intentionally has no CAS: the later transaction becomes the position.
  await first.send("begin;");
  const claims = JSON.stringify({
    iss: issuer,
    sub: ids.subject,
    role: "authenticated",
  });
  await first.send(
    `set local role authenticated; select set_config('request.jwt.claims','${claims}',true);`,
  );
  const resumeCommand = JSON.stringify({
    schemaVersion: 1,
    mutationId: randomUUID(),
    courseId: ids.course,
    versionId: ids.version,
    lessonId: ids.lesson,
    sectionId: null,
    expectedWorkspaceEpoch: "0",
  });
  const earlierResume = JSON.parse(
    await first.send(
      `select public.touch_resume('${resumeCommand}'::jsonb)::text;`,
    ),
  );
  assert.equal(earlierResume.ok, true);
  const laterResume = track(
    second.send(
      startSql(
        ids.subject,
        randomUUID(),
        "touch_resume",
        "0",
        "",
        ids.secondLesson,
      ),
    ),
  );
  await observeBlocked(observer, second, [first], laterResume);
  await first.send("commit;");
  const laterResult = acknowledgement(await laterResume.result);
  assert.equal(laterResult.data.lastLessonId, ids.secondLesson);
  assert.ok(
    Date.parse(laterResult.data.lastActivityAt) >=
      Date.parse(earlierResume.data.lastActivityAt),
  );
  assert.equal(
    await observer.send(
      `select last_lesson_id from public.enrollments where user_id='${appId}';`,
    ),
    ids.secondLesson,
  );

  // Identical concurrent resume retries update activity/workspace only once.
  const retryId = randomUUID();
  await holder.send(
    `begin; select user_id from private.user_quotas where user_id='${appId}' for update;`,
  );
  const retryOne = track(
    first.send(startSql(ids.subject, retryId, "touch_resume")),
  );
  await observeBlocked(observer, first, [holder], retryOne);
  const retryTwo = track(
    second.send(startSql(ids.subject, retryId, "touch_resume")),
  );
  await observeBlocked(observer, second, [holder, first], retryTwo);
  await holder.send("commit;");
  const retries = [
    acknowledgement(await retryOne.result),
    acknowledgement(await retryTwo.result),
  ];
  assert.ok(retries.every((r) => r.ok));
  assert.equal(retries.filter((r) => r.replayed).length, 1);
  assert.deepEqual(retries[0].data, retries[1].data);

  await observer.send(
    `delete from private.security_counters where user_id='${appId}';`,
  );
  // Absent preferences are serialized by the account lock; one revision-zero writer wins.
  await holder.send(
    `begin; select user_id from private.user_quotas where user_id='${appId}' for update;`,
  );
  const prefOne = track(
    first.send(startSql(ids.subject, randomUUID(), "save_preferences")),
  );
  await observeBlocked(observer, first, [holder], prefOne);
  const prefTwo = track(
    second.send(
      startSql(ids.subject, randomUUID(), "save_preferences", "0", "light"),
    ),
  );
  await observeBlocked(observer, second, [holder, first], prefTwo);
  await holder.send("commit;");
  const prefResults = [
    acknowledgement(await prefOne.result),
    acknowledgement(await prefTwo.result),
  ];
  assert.equal(prefResults.filter((r) => r.ok).length, 1);
  assert.equal(prefResults.find((r) => !r.ok).error.code, "CONFLICT");

  // A shared mutation ID creates one changed preference revision and one replay.
  const prefRetryId = randomUUID();
  await holder.send(
    `begin; select user_id from private.user_quotas where user_id='${appId}' for update;`,
  );
  const prefRetryOne = track(
    first.send(
      startSql(ids.subject, prefRetryId, "save_preferences", "1", "light"),
    ),
  );
  await observeBlocked(observer, first, [holder], prefRetryOne);
  const prefRetryTwo = track(
    second.send(
      startSql(ids.subject, prefRetryId, "save_preferences", "1", "light"),
    ),
  );
  await observeBlocked(observer, second, [holder, first], prefRetryTwo);
  await holder.send("commit;");
  const prefRetries = [
    acknowledgement(await prefRetryOne.result),
    acknowledgement(await prefRetryTwo.result),
  ];
  assert.ok(prefRetries.every((r) => r.ok));
  assert.equal(prefRetries.filter((r) => r.replayed).length, 1);
  assert.deepEqual(prefRetries[0].data, prefRetries[1].data);

  // Name retries serialize on the profile before the quota, without lock upgrades.
  const nameRetryId = randomUUID();
  await holder.send(
    `begin; select user_id from public.profiles where user_id='${appId}' for update;`,
  );
  const nameOne = track(
    first.send(
      startSql(
        ids.subject,
        nameRetryId,
        "save_profile_name",
        "0",
        "Synthetic first",
      ),
    ),
  );
  await observeBlocked(observer, first, [holder], nameOne);
  const nameTwo = track(
    second.send(
      startSql(
        ids.subject,
        nameRetryId,
        "save_profile_name",
        "0",
        "Synthetic first",
      ),
    ),
  );
  await observeBlocked(observer, second, [holder, first], nameTwo);
  await holder.send("commit;");
  const names = [
    acknowledgement(await nameOne.result),
    acknowledgement(await nameTwo.result),
  ];
  assert.ok(names.every((r) => r.ok));
  assert.equal(names.filter((r) => r.replayed).length, 1);
  assert.deepEqual(names[0].data, names[1].data);

  // Hold the earlier name save until the later one is observed waiting on it.
  await first.send(
    `begin; set local role authenticated; select set_config('request.jwt.claims','${claims}',true);`,
  );
  const earlyName = JSON.stringify({
    schemaVersion: 1,
    mutationId: randomUUID(),
    displayName: "Synthetic earlier",
  });
  assert.equal(
    JSON.parse(
      await first.send(
        `select public.save_profile_name('${earlyName}'::jsonb)::text;`,
      ),
    ).ok,
    true,
  );
  const laterName = track(
    second.send(
      startSql(
        ids.subject,
        randomUUID(),
        "save_profile_name",
        "0",
        "Synthetic later",
      ),
    ),
  );
  await observeBlocked(observer, second, [first], laterName);
  await first.send("commit;");
  assert.equal(acknowledgement(await laterName.result).ok, true);
  assert.equal(
    await observer.send(
      `select display_name from public.profiles where user_id='${appId}';`,
    ),
    "Synthetic later",
  );

  // Both name/preference lock orderings finish without overwriting the other setting.
  for (const leading of ["save_profile_name", "save_preferences"]) {
    await first.send(
      `begin; set local role authenticated; select set_config('request.jwt.claims','${claims}',true);`,
    );
    const revision = await observer.send(
      `select revision from public.user_preferences where user_id='${appId}';`,
    );
    const input =
      leading === "save_profile_name"
        ? {
            schemaVersion: 1,
            mutationId: randomUUID(),
            displayName: "Synthetic parallel",
          }
        : {
            schemaVersion: 1,
            mutationId: randomUUID(),
            expectedRevision: revision,
            patch: { focus: true },
          };
    assert.equal(
      JSON.parse(
        await first.send(
          `select public.${leading}('${JSON.stringify(input)}'::jsonb)::text;`,
        ),
      ).ok,
      true,
    );
    const following =
      leading === "save_profile_name"
        ? "save_preferences"
        : "save_profile_name";
    const waiting = track(
      second.send(
        startSql(
          ids.subject,
          randomUUID(),
          following,
          revision,
          "Synthetic parallel",
        ),
      ),
    );
    await observeBlocked(observer, second, [first], waiting);
    await first.send("commit;");
    assert.equal(acknowledgement(await waiting.result).ok, true);
  }
  assert.equal(
    await observer.send(
      `select focus from public.user_preferences where user_id='${appId}';`,
    ),
    "t",
  );

  // Deletion's exclusive profile lock must prevent any waiting learner mutation from creating work.
  for (const operation of [
    "start_lesson",
    "set_lesson_status",
    "set_review_flag",
    "save_note",
    "save_reflection",
    "save_evidence",
    "set_checklist",
    "touch_resume",
    "save_navigation",
    "save_preferences",
    "save_profile_name",
  ]) {
    await holder.send(`begin; select user_id from public.profiles where user_id='${deletingAppId}' for update;
    update public.profiles set account_state='deleting' where user_id='${deletingAppId}';`);
    const duringDeletion = track(
      first.send(startSql(ids.deletingSubject, randomUUID(), operation)),
    );
    await observeBlocked(observer, first, [holder], duringDeletion);
    await holder.send("commit;");
    const denied = acknowledgement(await duringDeletion.result);
    assert.equal(denied.ok, false);
    assert.equal(denied.error.code, "FORBIDDEN");
    assert.equal(
      await observer.send(
        `select count(*) from public.enrollments where user_id='${deletingAppId}';`,
      ),
      "0",
    );
    assert.equal(
      await observer.send(
        `select count(*) from public.lesson_progress where user_id='${deletingAppId}';`,
      ),
      "0",
    );
    assert.equal(
      await observer.send(
        `select count(*) from private.mutation_receipts where user_id='${deletingAppId}';`,
      ),
      "0",
    );
  }
  console.log(
    "Lesson concurrency passed: three status/review CAS races and one start/edit key race; note, reflection and evidence quota/CAS races; checklist independent-item/CAS/record-quota races; resume/navigation independence, CAS, last-commit and retry races; preference absent-row/CAS/retry and name retry/last-commit/cross-operation lock races; deletion blocks all eleven operations. Start regression checks: observed quota blocking in three identical-key races and one distinct-key race; observed deletion profile lock preventing workspace creation.",
  );
} finally {
  await Promise.all(
    sessions
      .filter((entry) => entry !== observer)
      .map((entry) => entry.close()),
  );
  if (observer) await observer.close();
  if (fixtureCreated) {
    const cleanup = session("cleanup");
    try {
      await initialize(cleanup);
      await cleanup.send(`begin;
        delete from auth.users where id in ('${ids.subject}','${ids.deletingSubject}');
        delete from private.app_users where id in ('${appId}','${deletingAppId}');
        set local session_replication_role=replica;
        delete from public.item_versions where course_id='${ids.course}';
        delete from public.item_identities where course_id='${ids.course}';
        delete from public.lesson_versions where course_id='${ids.course}';
        delete from public.milestone_versions where course_id='${ids.course}';
        delete from public.course_versions where course_id='${ids.course}';
        delete from public.lesson_routes where course_id='${ids.course}';
        delete from public.lesson_identities where course_id='${ids.course}';
        delete from public.course_routes where course_id='${ids.course}';
        delete from public.courses where id='${ids.course}'; commit;`);
    } finally {
      await cleanup.close();
    }
  }
}
