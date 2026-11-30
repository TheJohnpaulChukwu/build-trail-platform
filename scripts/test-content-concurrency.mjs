import assert from "node:assert/strict";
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
const prefix = `bt-content-${randomUUID()}`;

function session(suffix) {
  const name = `${prefix}-${suffix}`;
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
async function observeBlocked(observer, waiter, blocker, operation) {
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
      where w.application_name='${waiter.name}' and b.application_name='${blocker.name}'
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
  milestone: randomUUID(),
  first: randomUUID(),
  second: randomUUID(),
};
const slug = `concurrency-${ids.course}`;
let observer;
let fixtureCreated = false;
try {
  observer = session("observer");
  await initialize(observer);
  await observer.send(`begin;
    insert into public.courses(id,slug) values('${ids.course}','${slug}');
    insert into public.course_routes(slug,course_id,is_canonical) values('${slug}','${ids.course}',true);
    insert into public.lesson_identities(course_id,lesson_id) values('${ids.course}','${ids.lesson}');
    insert into public.lesson_routes(course_id,slug,lesson_id) values('${ids.course}','lesson','${ids.lesson}');
    insert into public.course_versions(id,course_id,version_label,source_hash,manifest_hash,title,summary,language)
      values('${ids.first}','${ids.course}','1.0.0',repeat('a',64),repeat('b',64),'Fixture','Fixture','python'),
            ('${ids.second}','${ids.course}','2.0.0',repeat('a',64),repeat('b',64),'Fixture','Fixture','python');
    insert into public.milestone_versions(version_id,course_id,milestone_id,title,position)
      select id,course_id,'${ids.milestone}','Milestone',0 from public.course_versions where course_id='${ids.course}';
    insert into public.lesson_versions(version_id,course_id,lesson_id,milestone_id,slug,title,position,required,body_markdown,content_hash,section_mapping,canonical_ast,ast_hash)
      select id,course_id,'${ids.lesson}','${ids.milestone}','lesson','Original',0,true,'Fixture',repeat('c',64),'[]',
        '{"schemaVersion":1,"blocks":[]}',repeat('d',64) from public.course_versions where course_id='${ids.course}';
    commit;`);
  fixtureCreated = true;

  const writer = session("writer-first");
  const freezer = session("freezer-second");
  await initialize(writer);
  await initialize(freezer);
  await writer.send(
    `begin; update public.lesson_versions set title='Committed before freeze' where version_id='${ids.first}' and lesson_id='${ids.lesson}';`,
  );
  const freeze = track(
    freezer.send(
      `begin; update public.course_versions set state='ready' where id='${ids.first}';`,
    ),
  );
  await observeBlocked(observer, freezer, writer, freeze);
  await writer.send("commit;");
  const freezeResult = await freeze.result;
  if (freezeResult.error) throw freezeResult.error;
  await freezer.send("commit;");
  assert.equal(
    await observer.send(
      `select v.state || ':' || l.title from public.course_versions v join public.lesson_versions l on l.version_id=v.id where v.id='${ids.first}';`,
    ),
    "ready:Committed before freeze",
  );
  await writer.close();
  await freezer.close();

  const firstFreeze = session("freezer-first");
  const lateWriter = session("writer-second");
  await initialize(firstFreeze);
  await initialize(lateWriter);
  await firstFreeze.send(
    `begin; update public.course_versions set state='ready' where id='${ids.second}';`,
  );
  const edit = track(
    lateWriter.send(
      `begin; update public.lesson_versions set title='Forbidden late edit' where version_id='${ids.second}' and lesson_id='${ids.lesson}';`,
    ),
  );
  await observeBlocked(observer, lateWriter, firstFreeze, edit);
  await firstFreeze.send("commit;");
  const editResult = await edit.result;
  assert.ok(
    editResult.error,
    "A write waiting behind a committed freeze must be rejected",
  );
  assert.match(editResult.error.message, /23514/);
  assert.match(
    editResult.error.message,
    /Accepted content snapshot is immutable/,
  );
  assert.equal(
    await observer.send(
      `select v.state || ':' || l.title from public.course_versions v join public.lesson_versions l on l.version_id=v.id where v.id='${ids.second}';`,
    ),
    "ready:Original",
  );
  console.log(
    "Content concurrency passed: both parent-lock orderings observed; late edit rejected and frozen snapshot unchanged.",
  );
} finally {
  // End transactions before fixture cleanup. Closing stdin rolls back unfinished work.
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
      await cleanup.send(`begin; set local session_replication_role=replica;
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
