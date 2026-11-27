# Indeed collection through Apify

The original app uses the same Supabase `jobs` table, deduplication and Gemini scoring as France Travail. No demonstration results are inserted. `src/lib/apify.ts` uses the documented `misceres/indeed-scraper` input and output. Dataset errors, invalid URLs and incomplete offers are rejected.

Activation requires `APIFY_API_TOKEN` on the server, `APIFY_ENABLED=true`, and `APIFY_INDEED_AUTHORIZED=true` only after permission for automated Indeed access has been confirmed. Indeed's terms require express written permission for automated access except their conditional robots.txt permission. Merely having an Apify token does not establish that permission. Do not bypass source protections.

The token was added to `.env.local`, validated against Apify, and stored as a Vercel production Secret. The account is FREE ($0 monthly base, $5 credits, $0 used at verification). Current actor pricing is pay-per-event ($0.006 per result on FREE). Collection remains disabled pending source authorization. No real Apify collection has been claimed or executed; never commit the token. Gmail also requires its own OAuth configuration.

The route `/api/cron/collect` runs at 06:00 and 15:00 UTC (07:00 and 16:00 Paris in winter; 08:00 and 17:00 in summer). Each slot is reserved atomically in Supabase, preventing concurrent duplicate runs. France Travail remains in this pipeline even when its API rejects authorization. Apify is skipped with an explicit reason until activation is complete. The owner can also start a search from Sync status.

Limits: two Apify attempts per UTC day, ten items per attempt, 120-second actor timeout, $0.05 maximum charge per pay-per-event actor run, $4 monthly usage ceiling below free credits, and a free-account check before starting. Unsupported actor pricing is refused. No subscription or paid service is purchased. Platform account limits remain authoritative. Gemini has an additional atomic limit of 80 requests per 24-hour window and stops on provider quota errors. Public visitors cannot invoke these calls.

Source documentation:

- https://apify.com/misceres/indeed-scraper/input-schema
- https://apify.com/misceres/indeed-scraper/output-schema
- https://docs.apify.com/api/v2/actors-runs-post
- https://docs.apify.com/api/v2/users-me-get
- https://docs.apify.com/api/v2/users-me-usage-monthly-get
- https://www.indeed.com/legal?hl=en_US

`npm test` covers successful and rejected API responses using isolated fixtures. These fixtures are tests, never production offers. A live collection and its current actor price must be verified after activation.
