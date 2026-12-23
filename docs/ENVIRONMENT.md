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
| `OPEN_ROUTER_API_KEY` | Server-only secret | OpenRouter multi-provider pool calls, smoke route, and legacy single-shot rollback |
| `OPEN_ROUTER_MODEL` | Server-only configuration | Non-secret OpenRouter model ID for the provider pool (defaults to `openrouter/free`) and legacy rollback |
| `GROQ_API_KEY` | Server-only secret | GroqCloud conversational `/api/ai-model` calls and multi-provider itinerary pool calls |
| `GROQ_MODEL` | Server-only configuration | Non-secret Groq model ID for `/api/ai-model` and pool fallback (defaults to `openai/gpt-oss-20b` in the pool) |
| `GROQ_ITINERARY_MODEL` | Server-only configuration | Optional non-secret Groq model ID override for itinerary pool and legacy single-shot generation; falls back to `GROQ_MODEL` |
| `AI_ITINERARY_PROVIDER` | Server-only configuration | Legacy `/api/ai-itinerary` single-shot provider selector (`groq` default or `openrouter` rollback) |
| `GEMINI_API_KEY` | Server-only secret | Google Gemini OpenAI-compatible multi-provider pool calls |
| `GEMINI_MODEL` | Server-only configuration | Primary non-secret Gemini model ID for the provider pool (defaults to `gemini-3.5-flash-lite`) |
| `GEMINI_FALLBACK_MODEL` | Server-only configuration | Optional secondary non-secret Gemini model ID registered as a distinct quota-bucket slot in the provider pool |
| `CLOUDFLARE_ACCOUNT_ID` | Server-only configuration | Cloudflare Workers AI account identifier required alongside `CLOUDFLARE_API_KEY` for the provider pool |
| `CLOUDFLARE_API_KEY` | Server-only secret | Cloudflare Workers AI API token for the provider pool |
| `CLOUDFLARE_MODEL` | Server-only configuration | Non-secret Cloudflare Workers AI model ID (defaults to `@cf/meta/llama-3.3-70b-instruct-fp8-fast`) |
| `COHERE_API_KEY` | Server-only secret | Cohere OpenAI-compatibility API key for the provider pool |
| `COHERE_MODEL` | Server-only configuration | Non-secret Cohere model ID (defaults to `command-a-03-2025`) |
| `HF_TOKEN` | Server-only secret | Optional HuggingFace router API token for the provider pool |
| `HF_MODEL` | Server-only configuration | Optional non-secret HuggingFace model ID for the provider pool |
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
