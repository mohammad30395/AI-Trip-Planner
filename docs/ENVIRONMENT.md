# Environment

Variable names only. Never commit or print values.

| Variable | Exposure | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Client-safe | Clerk browser initialization |
| `CLERK_SECRET_KEY` | Server-only | Clerk server operations |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL` | Client-safe | Clerk custom sign-in route |
| `NEXT_PUBLIC_CLERK_SIGN_UP_URL` | Client-safe | Clerk custom sign-up route |
| `NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL` | Client-safe | Clerk post sign-in fallback redirect |
| `NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL` | Client-safe | Clerk post sign-up fallback redirect |
| `NEXT_PUBLIC_CONVEX_URL` | Client-safe | Convex client URL |
| `NEXT_PUBLIC_CONVEX_SITE_URL` | Client-safe | Convex HTTP actions URL, if generated |
| `CONVEX_DEPLOYMENT` | Server-only | Generated Convex deployment identifier, if present |
| `CONVEX_DEPLOY_KEY` | Build/CI-only | Convex production or preview deploy key for Vercel build integration |
| `CLERK_JWT_ISSUER_DOMAIN` | Server-only | Convex auth configuration for Clerk JWT issuer |
| `OPEN_ROUTER_API_KEY` | Server-only | OpenRouter server calls; used only when `AI_ITINERARY_PROVIDER=openrouter` and by the smoke route |
| `OPEN_ROUTER_MODEL` | Server-only | Server-selected OpenRouter model for the rollback path |
| `GROQ_API_KEY` | Server-only secret | GroqCloud server calls during staged provider migration |
| `GROQ_MODEL` | Server-only configuration | Non-secret, server-selected Groq model ID |
| `GROQ_ITINERARY_MODEL` | Server-only configuration | Optional non-secret Groq model ID for final itinerary generation; falls back to `GROQ_MODEL` when unset or blank |
| `AI_ITINERARY_PROVIDER` | Server-only configuration | Final itinerary provider: `groq` (default) or `openrouter` rollback; unknown values use `groq`; no automatic fallback |
| `GEOAPIFY_API_KEY` | Server-only | Geoapify place-enrichment server calls |

`ARCJET_KEY` is removed and unused: Arcjet was removed from the project, no code
reads it, and it is intentionally not listed above. Delete it from `.env.local`
and rotate it if it was ever a live key.

Do not create or use `NEXT_PUBLIC_GEOAPIFY_API_KEY`. Geoapify calls must go
through a server route so the provider key is never exposed to the browser.

No Leaflet or OpenStreetMap secret is required for the selected map setup.
Do not create `NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN` as a current requirement.

Production deployment details live in `docs/PRODUCTION.md`. Do not copy
`.env.local` to Vercel or Convex; configure values in the relevant dashboard.
