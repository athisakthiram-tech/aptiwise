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

## Policy Story voice-over (Google Cloud Text-to-Speech)

The Story Maker's voice-over is made by `POST /api/story/voice`, which only answers logged-in advisors and calls Google Cloud Text-to-Speech with the Tamil and Indian-English WaveNet voices (`ta-IN-Wavenet-A/B`, `en-IN-Wavenet-A/B`). The key stays on the server.

One-time setup:

1. In Google Cloud Console, create (or pick) a project, enable billing, and enable the **Cloud Text-to-Speech API**.
2. Create an **API key** (APIs & Services → Credentials). Under **API restrictions**, restrict it to **Cloud Text-to-Speech API** only.
3. Optional but recommended: set a **budget alert** in Billing, so you are emailed if usage ever goes beyond the free WaveNet allowance.
4. Store the key as a Worker secret (never in `.env.local` committed to git or in `wrangler.jsonc`):

   ```bash
   npx wrangler secret put GOOGLE_TTS_API_KEY
   ```

Without the secret the endpoint answers `503 not_configured` and the Story Maker shows "Voice-over is not set up yet"; story videos without voice keep working.
