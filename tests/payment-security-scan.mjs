// Read-only, value-redacted source/client-bundle audit. Never logs file contents.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { parseEnv } from 'node:util';
import path from 'node:path';

const root = process.cwd();
const env = parseEnv(readFileSync('.env.local', 'utf8'));
const privilegedNames = [
  'CASHFREE_CLIENT_ID',
  'CASHFREE_CLIENT_SECRET',
  'SUPABASE_SERVICE_ROLE_KEY',
];
const secretValues = Object.entries(env)
  .filter(
    ([key, value]) =>
      /SECRET|PASSWORD|SERVICE_ROLE|TOKEN|CASHFREE_CLIENT_ID/.test(key) &&
      value.length >= 8,
  )
  .flatMap(([, value]) => [
    value,
    JSON.stringify(value).slice(1, -1),
    encodeURIComponent(value),
    Buffer.from(value).toString('base64'),
  ]);
const git = (...args) =>
  execFileSync('git', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  });
const files = [
  ...new Set([
    ...git('ls-files', '-z').split('\0'),
    ...git('ls-files', '--others', '--exclude-standard', '-z').split('\0'),
  ]),
].filter((file) => file && !file.startsWith('scripts/'));
const findings = [];
const patterns = [
  ['private-key', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ['credential-token', /(?:ghp_[A-Za-z0-9]{30,}|sb_secret_[A-Za-z0-9_-]{15,})/],
  ['credential-url', /postgres(?:ql)?:\/\/[^\s:]+:[^\s@]+@/],
];
for (const file of files) {
  if (!existsSync(file)) continue;
  const content = readFileSync(file).toString();
  if (secretValues.some((value) => content.includes(value)))
    findings.push({ file, rule: 'configured-secret' });
  for (const [rule, pattern] of patterns)
    if (pattern.test(content)) findings.push({ file, rule });
}
const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? walk(path.join(dir, entry.name))
      : [path.join(dir, entry.name)],
  );
const clientFiles = existsSync('dist/client') ? walk('dist/client') : [];
for (const file of clientFiles) {
  const content = readFileSync(file).toString();
  if (
    secretValues.some((value) => content.includes(value)) ||
    privilegedNames.some((name) => content.includes(name))
  ) {
    findings.push({
      file: path.relative(root, file),
      rule: 'privileged-client-material',
    });
  }
}
const localIgnored = ['.env.local', '.env.loadtest.local'].every((file) => {
  try {
    return Boolean(git('check-ignore', file).trim());
  } catch {
    return false;
  }
});
const publicPrivilege = Object.keys(env).some((key) =>
  /^NEXT_PUBLIC_.*(?:SECRET|SERVICE_ROLE|CASHFREE_CLIENT)/.test(key),
);
const sandboxConfig =
  env.CASHFREE_ENV === 'sandbox' && env.CASHFREE_API_VERSION === '2025-01-01';
const configSource = readFileSync('lib/cashfree/config.ts', 'utf8');
const environmentSource =
  configSource.includes("sandbox: {") &&
  configSource.includes("production: {") &&
  configSource.includes('https://sandbox.cashfree.com/pg') &&
  configSource.includes('https://api.cashfree.com/pg') &&
  configSource.includes("environment !== 'sandbox'") &&
  configSource.includes("environment !== 'production'");
const serverGuards = ['lib/cashfree/server.ts', 'lib/supabase/admin.ts'].every(
  (file) => readFileSync(file, 'utf8').includes("import 'server-only'"),
);
console.log(
  JSON.stringify(
    {
      sourceFilesScanned: files.length,
      browserFilesScanned: clientFiles.length,
      configuredPrivilegedValuesPresent: privilegedNames.every((name) =>
        Boolean(env[name]),
      ),
      localEnvironmentIgnored: localIgnored,
      publicPrivilegedVariable: publicPrivilege,
      sandboxConfiguration: sandboxConfig,
      environmentSource,
      serverOnlyGuards: serverGuards,
      findings,
    },
    null,
    2,
  ),
);
if (
  findings.length ||
  !localIgnored ||
  publicPrivilege ||
  !sandboxConfig ||
  !environmentSource ||
  !serverGuards ||
  !clientFiles.length
)
  process.exitCode = 1;
