# AptiWise backup and recovery runbook

This runbook covers Supabase PostgreSQL and Supabase Auth. It does not deploy or
back up the Cloudflare Worker.

## Recovery objectives

- Back up production every day while Supabase-managed backups are unavailable.
- Keep at least 30 daily logical backups, with one encrypted copy off the
  development computer.
- Test restoration into a new, isolated Supabase project every quarter.
- Never test a restore against production.

## Prerequisites

1. Install Docker Desktop and the current Supabase CLI.
2. In Supabase Dashboard, open **Connect** and copy the **Session pooler**
   connection string for the production project.
3. Supply the database password interactively or through a short-lived process
   environment variable. Never place it in this repository, a command-history
   file, or the backup directory.
4. Confirm `backups/` is ignored by Git before creating files:

   ```powershell
   git check-ignore -v backups/probe.txt
   ```

## Create a logical backup

Create a dated folder below `backups/`. Replace the connection-string
placeholder only in the current shell; do not save the populated command.

```powershell
$backupStamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$backupPath = Join-Path (Get-Location) "backups/$backupStamp"
New-Item -ItemType Directory -Path $backupPath | Out-Null

npx supabase db dump --db-url "<SESSION_POOLER_CONNECTION_STRING>" `
  --file "$backupPath/roles.sql" --role-only

npx supabase db dump --db-url "<SESSION_POOLER_CONNECTION_STRING>" `
  --file "$backupPath/schema.sql"

npx supabase db dump --db-url "<SESSION_POOLER_CONNECTION_STRING>" `
  --file "$backupPath/data.sql" --use-copy --data-only `
  --exclude "storage.buckets_vectors" `
  --exclude "storage.vector_indexes"

Get-ChildItem -LiteralPath $backupPath -File |
  Get-FileHash -Algorithm SHA256 |
  Select-Object Path, Hash |
  ConvertTo-Json |
  Set-Content -LiteralPath "$backupPath/checksums.json"
```

Verify all three SQL files are non-empty. Inspect only SQL headers and object
names; do not print `data.sql` to a shared terminal or log.

Encrypt the complete dated folder with an approved encrypted archive or backup
system before copying it off-device. The encryption key must be stored outside
the repository and separately from the archive.

## Backup contents

The supported full logical dump protects:

- `profiles`, `leads`, `activities`, `subscriptions`, and
  `lead_quota_counters` rows;
- table definitions, constraints, indexes, enum types, functions, triggers,
  grants, and RLS policies;
- Supabase Auth database records, including `auth.users` and password hashes;
- database migration-history records when the `supabase_migrations` schema is
  explicitly included or backed up separately.

Back up migration history separately when preparing a project-to-project
restore:

```powershell
npx supabase db dump --db-url "<SESSION_POOLER_CONNECTION_STRING>" `
  --file "$backupPath/history-schema.sql" --schema supabase_migrations

npx supabase db dump --db-url "<SESSION_POOLER_CONNECTION_STRING>" `
  --file "$backupPath/history-data.sql" --use-copy --data-only `
  --schema supabase_migrations
```

## Items not fully protected by a database dump

- Supabase Storage object bytes. Database metadata alone cannot recover deleted
  Storage files.
- Supabase Dashboard Auth settings, SMTP credentials, OAuth provider secrets,
  redirect allowlists, API keys, and project JWT configuration.
- Cloudflare Worker code, routes, domains, secrets, and deployment settings.
- External DNS configuration and third-party email-provider configuration.
- Custom role passwords, which Supabase downloadable backups omit.

Record non-secret Auth, redirect, SMTP, and Cloudflare configuration in a
separate disaster-recovery checklist. Keep all secrets in their respective
secret managers, not in the backup archive or Git.

## Safe recovery procedure

1. Declare an incident and stop writes if the source database is still running.
2. Preserve the damaged project; do not reset, delete, or restore over it.
3. Create a new isolated Supabase recovery project in the appropriate region.
4. Confirm the target project reference is not the production reference.
5. Restore roles, schema, and data into the new project with `psql`, using a
   single transaction and `ON_ERROR_STOP=1`, following Supabase's current
   backup/restore guide.
6. Restore migration history separately.
7. Reconfigure Auth redirect URLs, SMTP/OAuth providers, API keys, extensions,
   Realtime settings, and other Dashboard configuration.
8. Expect existing sessions to become invalid when the recovery project has a
   different JWT secret; require users to sign in again.
9. Validate table counts, lead ownership, quota-counter consistency, RLS,
   triggers, signup/login/recovery, and application reads in the isolated
   project.
10. Only after review and explicit approval, update application secrets and DNS
    in a planned cutover. Keep the original project unchanged until validation
    and rollback windows have passed.

Never run the restore command with the production connection string as the
target. Use a second person to verify the target project reference before any
restore.

