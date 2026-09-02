# Cloudflare Workers deployment

AptiWise uses Vinext's native Cloudflare Workers integration. The deployment command builds the application and then deploys the generated Worker with Wrangler.

## Required environment variables

Provide these at build time, using `.env.local` locally or protected CI environment variables:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `NEXT_PUBLIC_SITE_URL` — set this to the production HTTPS origin before the production build

Do not commit `.env.local` or copy these values into `wrangler.jsonc`.

For Cloudflare authentication, use `wrangler login` locally. In CI, store these as protected repository secrets:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`

The API token should use Cloudflare's Workers deployment permissions. Do not commit either value or add them to a command line.

## Validation

```sh
npm run check:vinext
npm run build
npm run deploy:cloudflare:dry-run
```

## Deployment

Run this only after reviewing the generated configuration and approving deployment:

```sh
npm run deploy:cloudflare
```

The command uses the official `@vinext/cloudflare` deployment CLI. `wrangler.jsonc` intentionally contains no account identifier, API token, Supabase value, or other secret.
