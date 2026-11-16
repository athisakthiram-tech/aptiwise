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

## Policy Story voice-over (Sarvam AI)

The Story Maker's voice-over is made by `POST /api/story/voice`, which only answers logged-in advisors and calls Sarvam AI text-to-speech (`https://api.sarvam.ai/text-to-speech`). The key stays on the server.

Voices: Tamil male `gokul_ta_narration` (Bulbul v4 Flash, the cheapest), Tamil female `kavitha`, English `aditya` / `priya` (Bulbul v3). A story is about 600 characters, so roughly Rs 0.60 per video on v4 Flash and Rs 1.80 on v3 (see https://docs.sarvam.ai/api-reference-docs/pricing). New verified accounts get free starting credits.

One-time setup:

1. Sign up at https://dashboard.sarvam.ai and verify the account.
2. Create an **API key** in the dashboard.
3. Store it as a Worker secret (never in git, `.env.local` you commit, or `wrangler.jsonc`):

   ```bash
   npx wrangler secret put SARVAM_API_KEY
   ```

4. Top up credits from **Settings → Billing → Add Credits** when the free credits run low.

Without the secret the endpoint answers `503 not_configured` and the Story Maker shows "Voice-over is not set up yet"; story videos without voice keep working.

## Expense chat bill photos (Google Gemini)

The expense chat at `/expenses` reads typed messages, pasted bills and bank/UPI SMS with free rules on the server (no AI, no cost). Bill **photos**, and messy text the rules cannot read, go to Google Gemini (`gemini-2.5-flash` by default) through `POST /api/expenses/chat`. Only the extracted items are saved; photos are never stored. Each user can send up to 40 bill photos a day.

One-time setup:

1. Open https://aistudio.google.com/apikey with a Google account and click **Create API key** (the free tier needs no card).
2. Store it as a Worker secret (never in git):

   ```bash
   npx wrangler secret put GEMINI_API_KEY
   ```

3. Optional: set `GEMINI_MODEL` to use a different Gemini model.

Without the secret, typed and pasted entries keep working and a bill photo gets the reply "Reading bill photos is not set up yet".
