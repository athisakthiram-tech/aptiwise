// Real multi-connection PostgreSQL tests. No Docker or migration application.
// Requires psql and an ALREADY provisioned local disposable database with the
// pending migration, named aptiwise_test_*. Connection is supplied only via env.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import {
  readFileSync,
  mkdtempSync,
  writeFileSync,
  rmSync,
  rmdirSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseEnv } from 'node:util';

const productionFixtures =
  process.env.ALLOW_PRODUCTION_SYNTHETIC_PAYMENT_TESTS === 'true';
const authorizedRef = process.env.APTIWISE_AUTHORIZED_PROJECT_REF;
if (productionFixtures) {
  const linkedRef = readFileSync('supabase/.temp/project-ref', 'utf8').trim();
  const config = parseEnv(readFileSync('.env.local', 'utf8'));
  if (
    !authorizedRef ||
    !/^[a-z0-9]{20}$/.test(authorizedRef) ||
    authorizedRef !== linkedRef ||
    new URL(config.NEXT_PUBLIC_SUPABASE_URL).hostname !==
      `${authorizedRef}.supabase.co`
  ) {
    console.log(
      'BLOCKED: explicitly authorized project does not match local project configuration.',
    );
    process.exit(2);
  }
}

if (!productionFixtures && !process.env.APTIWISE_TEST_DATABASE_URL) {
  console.log(
    'BLOCKED: disposable PostgreSQL test connection not configured; no database contacted.',
  );
  process.exit(2);
}
let url;
try {
  url = new URL(
    productionFixtures
      ? 'postgres://localhost/aptiwise_test_unused'
      : process.env.APTIWISE_TEST_DATABASE_URL,
  );
} catch {
  console.log('BLOCKED: invalid test database configuration.');
  process.exit(2);
}
if (
  !['postgres:', 'postgresql:'].includes(url.protocol) ||
  !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
  !/^\/aptiwise_test_[a-z0-9_]+$/.test(url.pathname)
) {
  console.log('BLOCKED: only loopback aptiwise_test_* databases are allowed.');
  process.exit(2);
}
const connection = {
  ...process.env,
  PGHOST: url.hostname,
  PGPORT: url.port || '5432',
  PGDATABASE: url.pathname.slice(1),
  PGUSER: decodeURIComponent(url.username),
  PGPASSWORD: decodeURIComponent(url.password),
  PGCONNECT_TIMEOUT: '5',
  PGOPTIONS: '-c statement_timeout=10000',
};
const user = randomUUID();
const otherUser = randomUUID();
const otherAttempt = randomUUID();
const attempt = randomUUID();
const productionAttempt = randomUUID();
const prefix = `atomic_fixture_${randomUUID().replaceAll('-', '')}`;
const sub = `${prefix}_sub`;
const otherSub = `${prefix}_other_sub`;
const productionSub = `${prefix}_production_sub`;
const event = (name) => `${prefix}_${name}`;
const eventKey = (name, environment = 'SANDBOX') =>
  environment === 'PRODUCTION' ? `PRODUCTION:${event(name)}` : event(name);
const q = (value) => "'" + value.replaceAll("'", "''") + "'";
const results = [];
const sessions = new Set();

function session() {
  const child = spawn('psql', ['-X', '-qAt', '-v', 'ON_ERROR_STOP=1'], {
    env: connection,
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true,
  });
  sessions.add(child);
  let output = '';
  child.stdout.on('data', (chunk) => {
    output += chunk;
  });
  // Never emit raw server errors; they may contain connection or fixture data.
  child.stderr.on('data', () => {});
  const done = new Promise((resolve, reject) => {
    child.on('error', () => reject(new Error('psql unavailable')));
    child.on('close', (code) => {
      sessions.delete(child);
      if (code === 0) resolve(output.trim());
      else reject(new Error('Database assertion/command failed'));
    });
  });
  void done.catch(() => {});
  return { child, done, output: () => output };
}
async function sql(text) {
  if (productionFixtures) return await linkedSql(text);
  const s = session();
  s.child.stdin.end(text);
  return await s.done;
}
async function linkedSql(text) {
  const dir = mkdtempSync(path.join(tmpdir(), 'aptiwise-synthetic-sql-'));
  const file = path.join(dir, 'fixture.sql');
  writeFileSync(file, `set statement_timeout='45s';\n${text}`, { mode: 0o600 });
  try {
    return await new Promise((resolve, reject) => {
      const child = spawn(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          `npx supabase db query --linked --project-ref ${authorizedRef} --file '${file.replaceAll("'", "''")}' --output json --log-level error`,
        ],
        { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true },
      );
      sessions.add(child);
      let output = '';
      let errors = '';
      child.stdout.on('data', (chunk) => {
        output += chunk;
      });
      child.stderr.on('data', (chunk) => {
        errors += chunk;
      });
      child.on('error', () =>
        reject(new Error('Linked SQL transport unavailable')),
      );
      child.on('close', (code) => {
        sessions.delete(child);
        if (code !== 0) {
          const state =
            /SQLSTATE[\s:]*([0-9A-Z]{5})/.exec(errors + output)?.[1] ??
            'unknown';
          const safeReason =
            /column reference "[a-z_]+" is ambiguous|permission denied for (?:table|function|schema) [a-z_]+|duplicate key value violates unique constraint "[a-z_]+"|syntax error at or near "[a-z_]+"/i.exec(
              errors + output,
            )?.[0] ?? 'Database command rejected';
          const error = new Error(`${safeReason}; SQLSTATE=${state}`);
          error.name = 'SafeDatabaseError';
          reject(error);
          return;
        }
        try {
          const parsed = JSON.parse(output.slice(output.indexOf('{')));
          resolve(
            (parsed.rows ?? [])
              .map((row) =>
                Object.values(row)
                  .map((value) =>
                    value === true
                      ? 't'
                      : value === false
                        ? 'f'
                        : (value ?? ''),
                  )
                  .join('|'),
              )
              .join('\n')
              .trim(),
          );
        } catch {
          reject(new Error('Unrecognized linked SQL response'));
        }
      });
    });
  } finally {
    // Only this freshly generated SQL file/directory is removed. No repo data.
    rmSync(file, { force: true });
    rmdirSync(dir);
  }
}
const start = '2026-09-04T00:10:00+05:30';
const end = '2026-10-04T00:10:00+05:30';
async function claim(
  name,
  time = '2026-09-04T00:20:00Z',
  type = 'SUBSCRIPTION_PAYMENT_SUCCESS',
  targetSub = sub,
  environment = 'SANDBOX',
) {
  return await sql(`select current_claim_token from public.claim_cashfree_webhook_event(
    ${q(eventKey(name, environment))},${q(type)},${q(targetSub)},${q(event(name) + '_hash')},${q(time)},120);`);
}
function apply(
  name,
  token,
  {
    time = '2026-09-04T00:20:00Z',
    payment = 'payment',
    status = 'ACTIVE',
    providerStatus,
    rank = 40,
    kind = 'ENTITLEMENT',
    targetAttempt = attempt,
    targetSub = sub,
    environment = 'SANDBOX',
    providerPaymentId = event(payment),
  } = {},
) {
  const active = status === 'ACTIVE';
  const ignore = kind === 'IGNORE';
  return `select outcome from public.apply_cashfree_webhook_event(
    ${q(eventKey(name, environment))},${q(token)},${q(targetAttempt)},${q(targetSub)},${!ignore ? q(providerPaymentId) : 'null'},
    ${q(time)},${rank},${q(kind)},${q(status)},${q(providerStatus ?? (ignore ? 'INITIALIZED' : status))},
    ${ignore ? 'null' : "'MONTHLY'"},${ignore ? 'null' : q(status)},${active ? q(end) : 'null'},
    ${q(ignore ? 'AUTH' : 'CHARGE')},${q(active ? 'SUCCESS' : 'FAILED')},49,'INR',${active ? q(start) : 'null'});`;
}
async function state() {
  return await sql(`select coalesce((select status::text||'|'||coalesce(current_period_end::text,'') from public.subscriptions where advisor_id=${q(user)}),'NONE')
    ||'/'||(select status||'|'||coalesce(provider_status,'') from public.payment_subscription_attempts where id=${q(attempt)});`);
}
async function reset() {
  await sql(`begin;
    delete from public.payment_webhook_applications where advisor_id in (${q(user)},${q(otherUser)});
    delete from public.payment_webhook_events where provider_subscription_id in (${q(sub)},${q(otherSub)},${q(productionSub)});
    delete from public.subscriptions where advisor_id in (${q(user)},${q(otherUser)});
    update public.payment_subscription_attempts set status='AUTH_PENDING',provider_status='INITIALIZED',last_event_at=null where id in (${q(attempt)},${q(otherAttempt)},${q(productionAttempt)}); commit;`);
}
async function test(name, fn) {
  const selectedTests = process.env.ATOMIC_TEST_FILTER
    ?.split(';')
    .map((value) => value.trim())
    .filter(Boolean);
  if (selectedTests?.length && !selectedTests.includes(name)) return;
  try {
    await reset();
    await fn();
    results.push({ test: name, result: 'PASS' });
    console.log(JSON.stringify(results.at(-1)));
  } catch (error) {
    results.push({
      test: name,
      result: 'FAIL',
      reason:
        error.name === 'SafeDatabaseError'
          ? error.message
          : 'Test assertion failed (details redacted)',
    });
    console.log(JSON.stringify(results.at(-1)));
    throw new Error('Stop after failed DB test');
  }
}
let fixtureCreated = false;
try {
  assert.equal(
    await sql(
      productionFixtures
        ? "select current_database()='postgres' and to_regclass('public.payment_webhook_applications') is not null;"
        : "select current_database() like 'aptiwise_test_%' and to_regclass('public.payment_webhook_applications') is not null;",
    ),
    't',
  );
  if (process.env.ATOMIC_HARNESS_PREFLIGHT_ONLY === 'true') {
    console.log('PASS: authorized linked PostgreSQL transport; no fixtures created.');
    process.exit(0);
  }
  await sql(`begin;
    insert into auth.users(id,email,raw_user_meta_data) values (${q(user)},${q(prefix + '@example.invalid')},'{"full_name":"Disposable atomic fixture"}');
    insert into auth.users(id,email,raw_user_meta_data) values (${q(otherUser)},${q(prefix + '_other@example.invalid')},'{"full_name":"Disposable atomic fixture B"}');
    insert into public.payment_subscription_attempts(id,advisor_id,provider,environment,logical_plan,provider_plan_id,
      provider_subscription_id,status,provider_status,expected_amount,currency,interval_type,intervals)
    values (${q(attempt)},${q(user)},'CASHFREE','SANDBOX','MONTHLY','aptiwise_monthly_49',${q(sub)},'AUTH_PENDING','INITIALIZED',49,'INR','MONTH',1);
    insert into public.payment_subscription_attempts(id,advisor_id,provider,environment,logical_plan,provider_plan_id,
      provider_subscription_id,status,provider_status,expected_amount,currency,interval_type,intervals)
    values (${q(otherAttempt)},${q(otherUser)},'CASHFREE','SANDBOX','MONTHLY','aptiwise_monthly_49',${q(otherSub)},'AUTH_PENDING','INITIALIZED',49,'INR','MONTH',1);
    insert into public.payment_subscription_attempts(id,advisor_id,provider,environment,logical_plan,provider_plan_id,
      provider_subscription_id,status,provider_status,expected_amount,currency,interval_type,intervals)
    values (${q(productionAttempt)},${q(otherUser)},'CASHFREE','PRODUCTION','MONTHLY','aptiwise_monthly_49',${q(productionSub)},'AUTH_PENDING','INITIALIZED',49,'INR','MONTH',1);
    commit;`);
  fixtureCreated = true;
  await test('valid charge commits entitlement + checkout + event completion', async () => {
    assert.equal(
      await sql(
        `begin; set local role service_role; ${apply('first', await claim('first'))} commit;`,
      ),
      'APPLIED',
    );
    assert.match(await state(), /^ACTIVE\|.*\/ACTIVE\|ACTIVE$/);
    assert.equal(
      await sql(
        `select processing_status from public.payment_webhook_events where event_key=${q(event('first'))};`,
      ),
      'PROCESSED',
    );
  });
  await test('sandbox and production charges remain environment isolated', async () => {
    const sharedPayment = event('shared_payment_identity');
    assert.equal(await sql(apply('sandbox_env', await claim('sandbox_env'), { providerPaymentId: sharedPayment })), 'APPLIED');
    const productionToken = await claim(
      'production_env',
      '2026-09-04T00:20:00Z',
      'SUBSCRIPTION_PAYMENT_SUCCESS',
      productionSub,
      'PRODUCTION',
    );
    assert.equal(
      await sql(apply('production_env', productionToken, {
        targetAttempt: productionAttempt,
        targetSub: productionSub,
        environment: 'PRODUCTION',
        providerPaymentId: sharedPayment,
      })),
      'APPLIED',
    );
    assert.equal(
      await sql(`select string_agg(environment,',' order by environment) from public.payment_webhook_applications where provider_payment_id=${q(sharedPayment)};`),
      'PRODUCTION,SANDBOX',
    );
    const mismatchToken = await claim(
      'production_mismatch',
      '2026-09-04T00:20:00Z',
      'SUBSCRIPTION_PAYMENT_SUCCESS',
      productionSub,
      'PRODUCTION',
    );
    await assert.rejects(
      sql(apply('production_mismatch', mismatchToken, {
        targetAttempt: attempt,
        targetSub: productionSub,
        environment: 'PRODUCTION',
      })),
    );
  });
  await test('stale worker rejected after reclaim, without state changes', async () => {
    const stale = await claim('lease');
    await sql(
      `update public.payment_webhook_events set lease_expires_at=clock_timestamp()-interval '1 second' where event_key=${q(event('lease'))};`,
    );
    const fresh = await claim('lease');
    const before = await state();
    assert.equal(await sql(apply('lease', stale)), 'STALE_CLAIM');
    assert.equal(await state(), before);
    assert.equal(await sql(apply('lease', fresh)), 'APPLIED');
  });
  await test('different event IDs for one payment do not apply twice', async () => {
    await sql(apply('first', await claim('first')));
    const before = await state();
    const later = '2026-09-05T00:00:00Z';
    assert.equal(
      await sql(
        apply('duplicate', await claim('duplicate', later), { time: later }),
      ),
      'DUPLICATE_PAYMENT',
    );
    assert.equal(await state(), before);
    assert.equal(
      await sql(
        `select count(*) from public.payment_webhook_applications where advisor_id=${q(user)};`,
      ),
      '1',
    );
  });
  await test('older failed charge cannot overwrite newer success', async () => {
    await sql(apply('new', await claim('new')));
    const before = await state();
    const time = '2026-09-03T23:00:00Z';
    await sql(
      apply('old', await claim('old', time, 'SUBSCRIPTION_PAYMENT_FAILED'), {
        time,
        status: 'PAST_DUE',
        rank: 30,
      }),
    );
    assert.equal(await state(), before);
  });
  await test('simultaneous duplicate payment IDs apply one successful receipt', async () => {
    const left = await claim('duplicate_left');
    const right = await claim('duplicate_right');
    const outcomes = await Promise.all([
      sql(apply('duplicate_left', left)),
      sql(apply('duplicate_right', right)),
    ]);
    assert.deepEqual(
      outcomes.sort((a, b) => a.localeCompare(b)),
      ['APPLIED', 'DUPLICATE_PAYMENT'],
    );
    assert.equal(
      await sql(
        `select count(*) from public.payment_webhook_applications where advisor_id=${q(user)} and entitlement_status='ACTIVE';`,
      ),
      '1',
    );
  });
  await test('failed payment can later succeed once; late failure cannot undo it', async () => {
    const failed = await claim(
      'failure',
      '2026-09-04T00:20:00Z',
      'SUBSCRIPTION_PAYMENT_FAILED',
    );
    await sql(apply('failure', failed, { status: 'PAST_DUE', rank: 30 }));
    await sql(apply('retry_success', await claim('retry_success')));
    const before = await state();
    const time = '2026-09-05T00:00:00Z';
    assert.equal(
      await sql(
        apply(
          'late_failure',
          await claim('late_failure', time, 'SUBSCRIPTION_PAYMENT_FAILED'),
          { time, status: 'PAST_DUE', rank: 30 },
        ),
      ),
      'DUPLICATE_PAYMENT',
    );
    assert.equal(await state(), before);
  });
  await test('invalid charge amount fails before any state writes', async () => {
    const token = await claim('invalid');
    const before = await state();
    await assert.rejects(
      sql(apply('invalid', token).replace(",49,'INR'", ",1,'INR'")),
    );
    assert.equal(await state(), before);
    assert.equal(
      await sql(
        `select count(*) from public.payment_webhook_applications where advisor_id=${q(user)};`,
      ),
      '0',
    );
  });
  await test('AUTH failure does not alter existing valid entitlement', async () => {
    await sql(apply('paid', await claim('paid')));
    const before = (await state()).split('/')[0];
    const time = '2026-09-05T00:00:00Z';
    await sql(
      apply('auth', await claim('auth', time, 'SUBSCRIPTION_AUTH_STATUS'), {
        time,
        status: 'FAILED',
        rank: 15,
        kind: 'IGNORE',
      }),
    );
    assert.equal((await state()).split('/')[0], before);
  });
  await test('AUTH pending failed and cancelled preserve existing valid entitlement', async () => {
    await sql(apply('paid_auth_guard', await claim('paid_auth_guard')));
    const before = (await state()).split('/')[0];
    for (const [name, status, providerStatus, rank] of [
      ['auth_pending_paid', 'AUTH_PENDING', 'PENDING', 10],
      ['auth_failed_paid', 'FAILED', 'FAILED', 15],
      ['auth_cancelled_paid', 'FAILED', 'CANCELLED', 15],
    ]) {
      const time = `2026-09-05T00:${rank}:00Z`;
      await sql(
        apply(name, await claim(name, time, 'SUBSCRIPTION_AUTH_STATUS'), {
          time,
          status,
          providerStatus,
          rank,
          kind: 'IGNORE',
        }),
      );
      assert.equal((await state()).split('/')[0], before);
    }
  });
  await test('injected constraint failure rolls back receipt, checkout and entitlement', async () => {
    const token = await claim('rollback');
    const before = await state();
    // Deliberate unique-binding conflict using only advisor B's synthetic row.
    // No shared-table trigger or production schema alteration is needed.
    await sql(`insert into public.subscriptions(advisor_id,plan,status,provider,provider_subscription_id)
      values (${q(otherUser)},'FREE','FREE','CASHFREE',${q(sub)});`);
    await assert.rejects(sql(apply('rollback', token)));
    assert.equal(await state(), before);
    assert.equal(
      await sql(
        `select count(*) from public.payment_webhook_applications where advisor_id=${q(user)};`,
      ),
      '0',
    );
    assert.equal(
      await sql(
        `select processing_status from public.payment_webhook_events where event_key=${q(event('rollback'))};`,
      ),
      'PROCESSING',
    );
  });
  await test('two real connections serialize competing same-time failure and success', async () => {
    const success = await claim('concurrent_success');
    const failure = await claim(
      'concurrent_failure',
      '2026-09-04T00:20:00Z',
      'SUBSCRIPTION_PAYMENT_FAILED',
    );
    if (productionFixtures) {
      const lockQuery = `select 1 from pg_locks where locktype='advisory'
        and objid=((hashtextextended(${q(user)},721347) & 4294967295)::oid)
        and database=(select oid from pg_database where datname=current_database())`;
      const a = sql(`begin;
        select pg_advisory_xact_lock(hashtextextended(${q(user)},721347));
        do $$ declare deadline timestamptz := clock_timestamp()+interval '30 seconds'; begin
          loop
            exit when exists(${lockQuery} and not granted);
            if clock_timestamp()>deadline then raise exception 'Synthetic lock waiter not observed'; end if;
            perform pg_sleep(0.1);
          end loop;
        end $$;
        ${apply('concurrent_success', success)} commit;`);
      void a.catch(() => {});
      let held = false;
      const deadline = Date.now() + 20000;
      while (Date.now() < deadline) {
        if ((await sql(`select exists(${lockQuery} and granted);`)) === 't') {
          held = true;
          break;
        }
      }
      assert.equal(held, true);
      const b = sql(
        apply('concurrent_failure', failure, { status: 'PAST_DUE', rank: 30 }),
      );
      await Promise.all([a, b]);
      assert.match(await state(), /^ACTIVE\|.*\/ACTIVE\|ACTIVE$/);
      return;
    }
    const a = session();
    a.child.stdin.write(
      `begin; select pg_advisory_xact_lock(hashtextextended(${q(user)},721347));\n\\echo FIXTURE_LOCKED\n`,
    );
    const deadline = Date.now() + 5000;
    while (!a.output().includes('FIXTURE_LOCKED')) {
      if (Date.now() > deadline) throw new Error('Fixture lock timeout');
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    const b = sql(
      apply('concurrent_failure', failure, { status: 'PAST_DUE', rank: 30 }),
    );
    // Confirm B is actually waiting on the advisor lock before releasing A.
    let waiting = false;
    while (Date.now() < deadline) {
      if (
        (await sql(
          `select exists(select 1 from pg_locks where locktype='advisory' and not granted and database=(select oid from pg_database where datname=current_database()));`,
        )) === 't'
      ) {
        waiting = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    assert.equal(waiting, true);
    a.child.stdin.end(`${apply('concurrent_success', success)} commit;`);
    await Promise.all([a.done, b]);
    assert.match(await state(), /^ACTIVE\|.*\/ACTIVE\|ACTIVE$/);
  });
  await test('normal users cannot execute the RPC or read the application ledger', async () => {
    assert.equal(
      await sql(`select not has_function_privilege('authenticated',p.oid,'EXECUTE')
      and not has_function_privilege('anon',p.oid,'EXECUTE') and has_function_privilege('service_role',p.oid,'EXECUTE')
      and not has_table_privilege('authenticated','public.payment_webhook_applications','SELECT')
      and not has_table_privilege('authenticated','public.payment_webhook_applications','INSERT')
      and not has_table_privilege('authenticated','public.payment_webhook_applications','UPDATE')
      and not has_table_privilege('anon','public.payment_webhook_applications','SELECT')
      and not has_table_privilege('authenticated','public.subscriptions','UPDATE')
      from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='apply_cashfree_webhook_event';`),
      't',
    );
    const token = await claim('permission');
    for (const role of ['anon', 'authenticated']) {
      await assert.rejects(
        sql(
          `begin; set local role ${role}; ${apply('permission', token)} rollback;`,
        ),
      );
    }
  });
  await test('AUTH success and pending cannot activate paid entitlement', async () => {
    for (const [name, status, rank] of [
      ['auth_success', 'AUTHORIZED', 20],
      ['auth_pending', 'AUTH_PENDING', 10],
    ]) {
      const token = await claim(
        name,
        '2026-09-04T00:20:00Z',
        'SUBSCRIPTION_AUTH_STATUS',
      );
      await sql(apply(name, token, { status, rank, kind: 'IGNORE' }));
      assert.equal(
        await sql(
          `select count(*) from public.subscriptions where advisor_id=${q(user)};`,
        ),
        '0',
      );
    }
  });
  await test('advisor binding mismatch cannot affect advisor B and RLS isolates advisor A', async () => {
    await sql(apply('advisor_a', await claim('advisor_a')));
    const token = await claim('forged_binding');
    await assert.rejects(
      sql(apply('forged_binding', token).replace(q(attempt), q(otherAttempt))),
    );
    assert.equal(
      await sql(
        `select count(*) from public.subscriptions where advisor_id=${q(otherUser)};`,
      ),
      '0',
    );
    assert.equal(
      await sql(`begin; set local role authenticated;
      set local request.jwt.claims=${q(JSON.stringify({ sub: otherUser, role: 'authenticated' }))};
      select count(*) from public.subscriptions where advisor_id=${q(user)}; rollback;`),
      '0',
    );
  });
} catch (error) {
  if (!results.some((result) => result.result === 'FAIL'))
    results.push({ test: 'database prerequisites', result: 'BLOCKED', reason: error.name === 'SafeDatabaseError' ? error.message : error.message === 'Unrecognized linked SQL response' ? error.message : 'Prerequisite check failed (details redacted)' });
  process.exitCode = 1;
} finally {
  for (const child of sessions) child.kill();
  if (fixtureCreated) {
    try {
      await reset();
      await sql(
        `begin; delete from auth.users where id=${q(user)} and email=${q(prefix + '@example.invalid')};
        delete from auth.users where id=${q(otherUser)} and email=${q(prefix + '_other@example.invalid')}; commit;`,
      );
      assert.equal(
        await sql(`select (select count(*) from auth.users where id in (${q(user)},${q(otherUser)}))
        +(select count(*) from public.profiles where id in (${q(user)},${q(otherUser)}))
        +(select count(*) from public.subscriptions where advisor_id in (${q(user)},${q(otherUser)}))
        +(select count(*) from public.payment_subscription_attempts where advisor_id in (${q(user)},${q(otherUser)}))
        +(select count(*) from public.payment_webhook_applications where advisor_id in (${q(user)},${q(otherUser)}))
        +(select count(*) from public.payment_webhook_events where provider_subscription_id in (${q(sub)},${q(otherSub)},${q(productionSub)}));`),
        '0',
      );
      results.push({ test: 'synthetic fixture cleanup', result: 'PASS' });
    } catch {
      results.push({ test: 'synthetic fixture cleanup', result: 'FAIL' });
      process.exitCode = 1;
    }
  }
}
console.log(JSON.stringify(results, null, 2));
