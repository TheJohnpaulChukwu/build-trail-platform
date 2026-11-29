import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
const engine =
  process.env.CONTAINER_ENGINE ??
  (existsSync("/var/run/docker.sock") ? "docker" : "podman");
if (!["docker", "podman"].includes(engine))
  throw new Error("Unsupported test container engine");
const name = `buildtrail-core-test-${randomUUID()}`;
function run(args, input) {
  const result = spawnSync(engine, args, { encoding: "utf8", input });
  if (result.status !== 0)
    throw new Error(result.stderr || "Container command failed");
  return result.stdout;
}
/** Keep each SQL input in its own session while amortizing container startup. */
function isolatedSqlBatch(statements) {
  return statements.map((sql) => `${sql}\n;\n\\connect\n`).join("");
}
try {
  run([
    "run",
    "--rm",
    "-d",
    "--name",
    name,
    "-e",
    `POSTGRES_PASSWORD=${randomUUID()}`,
    "docker.io/library/postgres@sha256:74935e72241653ca55e0414067e6d8763aceb8a810eb51b452253ec3dcfc4336",
  ]);
  let ready = false;
  for (let attempt = 0; attempt < 120; attempt++) {
    if (
      spawnSync(
        engine,
        ["exec", name, "pg_isready", "-h", "127.0.0.1", "-U", "postgres"],
        {
          stdio: "ignore",
        },
      ).status === 0
    ) {
      ready = true;
      break;
    }
    await setTimeout(250);
  }
  if (!ready) throw new Error("Core test PostgreSQL did not become ready");
  const roleMigration = readFileSync(
    "database/migrations/core/20261127010000_application_role.sql",
    "utf8",
  );
  const adminSql = (input) =>
    run(
      [
        "exec",
        "-i",
        name,
        "psql",
        "-X",
        "-v",
        "ON_ERROR_STOP=1",
        "-U",
        "postgres",
      ],
      input,
    );
  // Verify batching preserves committed work, clears session state, rolls back
  // unfinished transactions and never runs later inputs after a SQL error.
  adminSql(
    isolatedSqlBatch([
      "create table public.batch_probe(value int); insert into public.batch_probe values (1); create temporary table batch_temp(value int); set application_name = 'batch-probe'; begin; insert into public.batch_probe values (2)",
      "do $$ begin assert (select count(*) = 1 from public.batch_probe); assert to_regclass('pg_temp.batch_temp') is null; assert current_setting('application_name') <> 'batch-probe'; end $$",
    ]),
  );
  let batchRejected = false;
  try {
    adminSql(
      isolatedSqlBatch([
        "select 1 / 0",
        "insert into public.batch_probe values (3)",
      ]),
    );
  } catch (error) {
    if (!error.message.includes("division by zero")) throw error;
    batchRejected = true;
  }
  if (!batchRejected) throw new Error("Migration batch ignored SQL failure");
  adminSql(
    "do $$ begin assert (select count(*) = 1 from public.batch_probe); end $$; drop table public.batch_probe;",
  );
  adminSql(
    "create role buildtrail_test_privileged bypassrls; create role buildtrail_user; grant buildtrail_test_privileged to buildtrail_user;",
  );
  const rejected = spawnSync(
    engine,
    [
      "exec",
      "-i",
      name,
      "psql",
      "-X",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      "postgres",
    ],
    { input: roleMigration, encoding: "utf8" },
  );
  if (
    rejected.status === 0 ||
    !rejected.stderr.includes("inherits other roles")
  )
    throw new Error("Unsafe inherited role was accepted");
  adminSql(
    "revoke buildtrail_test_privileged from buildtrail_user; alter role buildtrail_user createrole;",
  );
  const privileged = spawnSync(
    engine,
    [
      "exec",
      "-i",
      name,
      "psql",
      "-X",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      "postgres",
    ],
    { input: roleMigration, encoding: "utf8" },
  );
  if (
    privileged.status === 0 ||
    !privileged.stderr.includes("unsafe capabilities")
  )
    throw new Error("Unsafe role attributes were accepted");
  adminSql("drop role buildtrail_user; drop role buildtrail_test_privileged;");
  const readerMigration = readFileSync(
    "database/migrations/core/20261128010000_content_reader_role.sql",
    "utf8",
  );
  adminSql("create role buildtrail_reader createrole;");
  function rejectReaderRole() {
    const rejected = spawnSync(
      engine,
      [
        "exec",
        "-i",
        name,
        "psql",
        "-X",
        "-v",
        "ON_ERROR_STOP=1",
        "-U",
        "postgres",
      ],
      { input: readerMigration, encoding: "utf8" },
    );
    if (
      rejected.status === 0 ||
      !rejected.stderr.includes("unsafe capabilities")
    )
      throw new Error("Unsafe content reader role was accepted");
  }
  rejectReaderRole();
  adminSql(
    "alter role buildtrail_reader nocreaterole; create role buildtrail_test_privileged bypassrls; grant buildtrail_test_privileged to buildtrail_reader;",
  );
  rejectReaderRole();
  adminSql(
    "drop role buildtrail_reader; drop role buildtrail_test_privileged;",
  );
  for (const database of ["postgres", "replay"]) {
    if (database === "replay")
      run(["exec", name, "createdb", "-U", "postgres", "replay"]);
    const sql = (input) =>
      run(
        [
          "exec",
          "-i",
          name,
          "psql",
          "-X",
          "-v",
          "ON_ERROR_STOP=1",
          "-U",
          "postgres",
          "-d",
          database,
        ],
        input,
      );
    // One container process per upgrade checkpoint, with a fresh PostgreSQL
    // session per migration. Keep autocommit and stop on the first SQL error.
    const applyMigrations = (files) => {
      if (files.length === 0) return;
      sql(
        isolatedSqlBatch(
          files.map(
            (file) =>
              `\\echo Applying ${file}\n${readFileSync(`database/migrations/core/${file}`, "utf8")}`,
          ),
        ),
      );
    };
    const migrations = readdirSync("database/migrations/core")
      .filter((f) => f.endsWith(".sql"))
      .sort();
    const baseline = migrations.filter((f) => f.startsWith("20261127"));
    const upgrades = migrations.filter((f) => !f.startsWith("20261127"));
    applyMigrations(baseline);
    // Preserve real application data across the first course-schema upgrade.
    sql(`insert into private.app_users(id) values ('90000000-0000-4000-8000-000000000001');
      insert into public.user_preferences(user_id,theme,revision)
      values ('90000000-0000-4000-8000-000000000001','dark',7);`);
    const courseMigrations = upgrades.filter((f) => f.startsWith("20261128"));
    const laterMigrations = upgrades.filter((f) => !f.startsWith("20261128"));
    applyMigrations(courseMigrations);
    // Seed the merged course schema before upgrading to enrollment storage.
    sql(
      `begin; ${readFileSync("database/supabase/tests/database/fixtures/content.inc", "utf8")} commit;`,
    );
    const snapshotQuery = `select jsonb_build_object(
      'courses', (select jsonb_agg(to_jsonb(c) order by id) from public.courses c),
      'versions', (select jsonb_agg(to_jsonb(v) order by id) from public.course_versions v),
      'lessons', (select jsonb_agg(to_jsonb(l) order by version_id, lesson_id) from public.lesson_versions l)
    )::text;`;
    const beforeUpgrade = sql(snapshotQuery);
    const enrollmentMigrations = laterMigrations.filter((f) =>
      f.startsWith("20261129"),
    );
    const learnerMigrations = laterMigrations.filter(
      (f) => !f.startsWith("20261129"),
    );
    applyMigrations(enrollmentMigrations);
    sql(`insert into public.enrollments(user_id, course_id, pinned_version_id, workspace_revision)
      values ('90000000-0000-4000-8000-000000000001',
        'c1000000-0000-4000-8000-000000000001',
        'd1000000-0000-4000-8000-000000000004', 7);`);
    const enrollmentSnapshot =
      "select to_jsonb(e)::text from public.enrollments e;";
    const enrollmentBefore = sql(enrollmentSnapshot);
    applyMigrations(
      learnerMigrations.filter((file) => file.startsWith("20261130")),
    );
    sql(`insert into public.lesson_progress(user_id,course_id,lesson_id,status,completed_at,completed_version_id,needs_review,revision)
      values('90000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000001',
      'e1000000-0000-4000-8000-000000000001','completed','2026-01-01T00:00:00Z','d1000000-0000-4000-8000-000000000004',true,9);
      update private.user_quotas set study_record_count=1 where user_id='90000000-0000-4000-8000-000000000001';`);
    const progressSnapshot =
      "select jsonb_build_object('progress',(select jsonb_agg(to_jsonb(p)) from public.lesson_progress p),'quotas',(select jsonb_agg(to_jsonb(q)) from private.user_quotas q))::text;";
    const progressBefore = sql(progressSnapshot);
    applyMigrations(
      learnerMigrations.filter(
        (file) => file.startsWith("20261201") || file.startsWith("20261202"),
      ),
    );
    // Existing private notes must survive the reflection schema upgrade unchanged.
    sql(`insert into public.lesson_notes(user_id,course_id,lesson_id,body,revision)
      values('90000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000001',
      'e1000000-0000-4000-8000-000000000001','Synthetic retained note',5);
      update private.user_quotas set study_record_count=2,text_bytes=23
      where user_id='90000000-0000-4000-8000-000000000001';`);
    const noteSnapshot =
      "select jsonb_build_object('notes',(select jsonb_agg(to_jsonb(n)) from public.lesson_notes n),'quotas',(select jsonb_agg(to_jsonb(q)) from private.user_quotas q))::text;";
    const noteBefore = sql(noteSnapshot);
    applyMigrations(
      learnerMigrations.filter((file) => file.startsWith("20261203")),
    );
    if (sql(noteSnapshot) !== noteBefore)
      throw new Error(
        "Reflection upgrade changed existing notes or quota accounting",
      );
    sql(`insert into public.item_identities(course_id,lesson_id,item_id,kind)
      values('c1000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001',
      'a1000000-0000-4000-8000-000000000020','reflection');
      insert into public.reflection_answers(user_id,course_id,lesson_id,item_id,body,revision)
      values('90000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000001',
      'e1000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000020','Retained reflection',6);
      update private.user_quotas set study_record_count=3,text_bytes=42
      where user_id='90000000-0000-4000-8000-000000000001';`);
    const reflectionSnapshot =
      "select jsonb_build_object('answers',(select jsonb_agg(to_jsonb(r)) from public.reflection_answers r),'notes',(select jsonb_agg(to_jsonb(n)) from public.lesson_notes n),'quotas',(select jsonb_agg(to_jsonb(q)) from private.user_quotas q))::text;";
    const reflectionBefore = sql(reflectionSnapshot);
    applyMigrations(
      learnerMigrations.filter((file) => file.startsWith("20261204")),
    );
    if (sql(reflectionSnapshot) !== reflectionBefore)
      throw new Error(
        "Evidence upgrade changed retained text or quota accounting",
      );
    sql(`insert into public.lesson_evidence(user_id,course_id,lesson_id,body,revision)
      values('90000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000001',
      'e1000000-0000-4000-8000-000000000001','Retained evidence',7);
      update private.user_quotas set study_record_count=4,text_bytes=59
      where user_id='90000000-0000-4000-8000-000000000001';`);
    const evidenceSnapshot =
      "select jsonb_build_object('evidence',(select jsonb_agg(to_jsonb(e)) from public.lesson_evidence e),'notes',(select jsonb_agg(to_jsonb(n)) from public.lesson_notes n),'answers',(select jsonb_agg(to_jsonb(r)) from public.reflection_answers r),'quotas',(select jsonb_agg(to_jsonb(q)) from private.user_quotas q))::text;";
    const evidenceBefore = sql(evidenceSnapshot);
    applyMigrations(
      learnerMigrations.filter((file) => file.startsWith("20261205")),
    );
    if (sql(evidenceSnapshot) !== evidenceBefore)
      throw new Error(
        "Checklist upgrade changed existing private text or quota accounting",
      );
    sql(`insert into public.item_identities(course_id,lesson_id,item_id,kind)
      values('c1000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000030','checklist');
      insert into public.checklist_answers(user_id,course_id,lesson_id,item_id,checked,revision)
      values('90000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000030',false,8);`);
    const navigationSnapshot =
      "select jsonb_build_object('enrollments',(select jsonb_agg(to_jsonb(e)) from public.enrollments e),'checklists',(select jsonb_agg(to_jsonb(c)) from public.checklist_answers c),'progress',(select jsonb_agg(to_jsonb(p)) from public.lesson_progress p),'quotas',(select jsonb_agg(to_jsonb(q)) from private.user_quotas q))::text;";
    const navigationBefore = sql(navigationSnapshot);
    applyMigrations(
      learnerMigrations.filter((file) => file.startsWith("20261206")),
    );
    if (
      sql(navigationSnapshot) !== navigationBefore ||
      sql(evidenceSnapshot) !== evidenceBefore
    )
      throw new Error(
        "Navigation upgrade changed existing workspace or learner work",
      );
    const settingsSnapshot =
      "select jsonb_build_object('profiles',(select jsonb_agg(to_jsonb(p)) from public.profiles p),'preferences',(select jsonb_agg(to_jsonb(p)) from public.user_preferences p))::text;";
    const settingsBefore = sql(settingsSnapshot);
    applyMigrations(
      learnerMigrations.filter((file) => file.slice(0, 8) > "20261206"),
    );
    if (
      sql(settingsSnapshot) !== settingsBefore ||
      sql(navigationSnapshot) !== navigationBefore ||
      sql(evidenceSnapshot) !== evidenceBefore
    )
      throw new Error(
        "Account settings upgrade changed existing account or learner data",
      );
    sql("delete from public.checklist_answers;");
    sql("delete from public.lesson_evidence;");
    sql(`delete from public.reflection_answers;
      update private.user_quotas set study_record_count=2,text_bytes=23
      where user_id='90000000-0000-4000-8000-000000000001';`);
    sql(`delete from public.lesson_notes;
      update private.user_quotas set study_record_count=1,text_bytes=0
      where user_id='90000000-0000-4000-8000-000000000001';`);
    if (sql(progressSnapshot) !== progressBefore)
      throw new Error(
        "Progress API upgrade changed existing learner progress or quotas",
      );
    if (sql(enrollmentSnapshot) !== enrollmentBefore)
      throw new Error("Learner upgrade changed an existing enrollment");
    sql(`do $$ begin
      assert (select enrollment_count = 1 from private.user_quotas
        where user_id = '90000000-0000-4000-8000-000000000001'),
        'learner upgrade did not account for the existing enrollment';
      end $$;`);
    if (sql(snapshotQuery) !== beforeUpgrade)
      throw new Error("Enrollment upgrade changed existing course snapshots");
    // This cluster is disposable and contains only the synthetic fixture above.
    sql("truncate public.courses cascade;");
    sql(`do $$ begin
      assert exists(select 1 from public.user_preferences
        where user_id='90000000-0000-4000-8000-000000000001' and theme='dark' and revision=7),
        'course migration changed existing preferences';
      assert exists(select 1 from private.user_quotas where user_id='90000000-0000-4000-8000-000000000001'),
        'course migration removed application quota';
      end $$;
      delete from private.app_users where id='90000000-0000-4000-8000-000000000001';`);
    for (const file of readdirSync("database/tests")
      .filter((f) => f.endsWith(".sql"))
      .sort()) {
      sql(
        readFileSync(`database/tests/${file}`, "utf8").replace(
          "-- CONTENT_FIXTURE",
          readFileSync(
            "database/supabase/tests/database/fixtures/content.inc",
            "utf8",
          ),
        ),
      );
    }
  }
  console.log(
    "Core migrations, upgrade preservation and database invariants passed on vanilla PostgreSQL 18 without Supabase.",
  );
} finally {
  spawnSync(engine, ["rm", "-f", name], { stdio: "ignore" });
}
