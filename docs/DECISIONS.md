# Decisions

## 2026 Technical Decisions

- Use the current stable Next.js App Router rather than pinning to tutorial-era framework versions.
- Use `proxy.ts` for request interception on Next.js 16+. Use `middleware.ts` only if the installed framework version requires it.
- Use Clerk for authentication and billing.
- Convex authentication must use verified server identity. Never authorize with a client-supplied `userId`.
- Use Convex document IDs as trip identifiers until a public slug requirement is introduced.
- Store trip ownership with the Convex-authenticated identity key derived on the server, never with a client-supplied owner field.
- Keep Convex user profiles minimal for app display/state. Clerk remains the source of truth for authentication and billing.
- Use a Generative UI mapping where model/data output selects from pre-built typed React components; model output must never generate JSX.
- Define AI response contracts in shared TypeScript plus strict JSON Schemas before any model call is connected.
- Parse unknown model output through dependency-free guards that return typed data or explicit validation errors.
- Call OpenRouter only from a server route through the OpenAI SDK compatible endpoint.
- Prefer strict JSON Schema structured output when the selected model and endpoint support it.
- Use the official OpenRouter OpenAI-compatible base URL in a server-only client module.
- Protect temporary AI smoke routes with Clerk before provider work begins.
- Treat OpenRouter provider errors as server diagnostics only; browser responses must not include raw provider errors, headers, request IDs, or key material.
- Apply explicit timeout/abort handling to OpenRouter calls before wiring product flows.
- Use `/api/ai-model` as the authenticated AI conversation boundary. The client sends compact context only, never secrets or authorization identifiers.
- Use `/api/ai-itinerary` as the distinct authenticated final-generation boundary so conversational and itinerary schemas cannot be confused.
- Store generated final itineraries in client state only until the Convex persistence milestone.
- Treat model-generated prices, place details, ratings, business availability, and coordinates as unverified; UI price labels must say they are generated estimates.
- Call Geoapify only from the server through an internal place-enrichment route.
- Use Geoapify Geocoding Search for free-text semantic place lookup.
- Use the provider-neutral route `app/api/place-enrichment/route.ts` for place lookups.
- Geoapify Place Details may be used after lookup for optional additional details or images, and Place Details failures must fall back to the base geocoding result.
- Request a small Geoapify candidate set and rank candidates server-side before accepting any result as canonical.
- Treat only `verified` and `probable` provider matches as canonical. Return a no-confident-match lookup instead of silently accepting an unrelated candidate.
- Never treat `results[0]` as canonical without passing deterministic name, context, category/type, country, and local-distance checks.
- Skip canonical lookup for generic activities such as local meals, check-in/freshen-up, free time, and transport transfer text.
- Use supported Geoapify geocoding parameters such as `type`, `filter`, `bias`, and `limit`; do not invent provider parameters.
- Reject geographically inconsistent place candidates when trusted destination country or city context is available.
- Use `LOCAL_POI_MAX_DISTANCE_METERS` as the named destination-local POI distance gate when provider distance is available; the current 120 km limit covers common destination-region attractions while excluding obviously distant candidates.
- Treat provider-enriched `providerPlaceId`, formatted address, and coordinates as canonical for maps only after conservative match acceptance.
- Do not trust model-generated coordinates as canonical.
- Keep place images optional and provide placeholder fallbacks when provider images are absent.
- Render provider images only after HTTPS URL validation.
- Normalize remote place/destination images through the app-level `ExternalImage`
  contract with explicit `exact_place` or `representative` semantics and
  required alt text.
- Check Geoapify Place Details image metadata first for accepted canonical
  places, then use the provider-neutral image resolver for approved secondary
  URL-only sources.
- Use Wikimedia Commons as the current secondary image provider for
  representative destination covers and accepted exact places, including hotels,
  only through strict exact-place title matching. Ambiguous or unrelated hotel
  media must keep the neutral image fallback.
- Allow only `upload.wikimedia.org` and `thumb.wikimedia.org` image URLs in the
  current renderer; Commons source-page URLs are metadata only. Do not add
  wildcard image hosts, scrape Google Images, or accept AI-invented image URLs.
- Do not store image files, base64 images, blobs, downloaded bytes, or image
  cache payloads in Convex. Use on-demand URL metadata only unless a later
  persistence milestone explicitly adds a small metadata cache.
- Respect Geoapify free-plan limits and OpenStreetMap attribution requirements.
- Never log full Geoapify request URLs because the API key is a provider query parameter.
- Keep place enrichment in memory/UI-only for now. Do not change Convex schema until map or persistence requirements make persisted canonical place data necessary.
- Trip generation currently has no application-level generation quota beyond
  existing authentication and provider limits. A replacement quota mechanism may
  be added later, but this project must not silently recreate the removed quota
  with memory, cookies, IP state, Convex, Clerk metadata, or another service.
- Clerk Billing premium status may still be reported by the final-generation
  server boundary, but ordinary authenticated trip generation does not depend on
  premium access.
- Use Clerk's server-side `has({ feature })` authorization check with the
  confirmed dashboard feature key `unlimited_trip_generation`.
- The installed Clerk SDK's type hints include scoped examples such as
  `user:*`, but current Clerk B2C Billing documentation checks feature access
  with the configured dashboard feature slug directly.
- Never accept `isPremium`, plan names, subscription flags, or entitlement
  claims from the client as authorization.
- Render `/pricing` with Clerk's current `PricingTable` for user plans because
  this product bills individual trip-planning users rather than organizations.
- Clerk Billing owns checkout and subscription management; do not integrate
  Stripe directly for this project.
- Do not store subscription status in Convex as security truth. Clerk remains
  the billing authority.
- Do not expose Clerk billing internals to the browser. The final-generation
  route returns only a small Free/Premium access status for UI display.
- Run Leaflet client-side and clean up map instances on unmount.
- Feed Leaflet provider-neutral normalized place data with accepted match status, not raw Geoapify JSON.
- Configure base-map tile URLs in application code/configuration; never accept a
  tile URL from user input.
- Keep `/pricing` public so unauthenticated visitors can review access options before signing in. Enforce paid entitlement checks later at billing-protected server/data boundaries, not by hiding the pricing page.

## 2026 Place Provider Deviation

- Original provider in the prompt pack: Google Places API (New).
- Replacement provider for this build: Geoapify.
- Reason: the Google Cloud billing/payment prerequisite is unavailable for this project.
- The current architecture must not pretend Geoapify is Google Places.
- `GEOAPIFY_API_KEY` is server-only. Do not create or use `NEXT_PUBLIC_GEOAPIFY_API_KEY`.
- AI coordinates remain hints only; provider-enriched coordinates are canonical for map rendering.

## 2026 Map Provider Deviation

- Original map provider in the prompt pack: Mapbox GL JS with a public Mapbox token and future 3D/globe-style map assumptions.
- Replacement map approach for this build: Leaflet client components with an OpenStreetMap-compatible tile layer.
- Reason: the Mapbox payment-method onboarding prerequisite is unavailable for this project.
- The product changes from a planned 3D globe/map experience to a stable 2D interactive map unless a later approved provider is added.
- No `NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN`, Leaflet secret, or OpenStreetMap secret is required for the selected setup.
- Geoapify remains the server-side source for canonical `providerPlaceId`, formatted address, and coordinates used by maps.
- AI coordinates remain hints only and must not be displayed as verified map coordinates.
- Leaflet map code must consume normalized provider-neutral place data, then render markers and popups; it must not depend on raw Geoapify JSON.
- Public `tile.openstreetmap.org` standard tiles are not an unlimited production CDN or SLA-backed service. Any use must follow the current OSM tile usage policy, including visible OpenStreetMap attribution, valid web Referer behavior, caching, and no bulk download, preload, or offline tile scraping.
- Use Leaflet 1.9.x stable for the initial map. Do not opt into Leaflet 2.0 alpha without a later explicit migration decision.
- The Leaflet map uses the standard HTTPS OpenStreetMap tile URL controlled by application code, no map token, and no arbitrary tile URL input.
- Use project-owned Leaflet `divIcon` markers instead of relying on default marker image asset paths in the Next.js bundle.
- Build Leaflet popups with DOM text nodes. Never pass model or itinerary HTML directly to `bindPopup` or `setContent`.

## 2026 Production Deployment Decisions

- Target Node.js `24.x` and npm `11.x` for Vercel builds/functions.
- Use `npm run build:vercel` as the Vercel Build Command so Convex deploys
  functions and supplies `NEXT_PUBLIC_CONVEX_URL` to the Next.js production
  build through `convex deploy --cmd`.
- Store production variables in Vercel and Convex dashboards, not by copying
  `.env.local`.
- Keep `GEOAPIFY_API_KEY` server-only in Vercel and keep
  `CLERK_JWT_ISSUER_DOMAIN` in the Convex deployment environment.
- Production launch does not require Mapbox setup or a public map token.
- Public OpenStreetMap standard tiles remain a modest-use, best-effort option
  only; production traffic beyond that requires a compliant OSM-derived tile
  provider or self-hosted tiles.

## 2026 Staged AI Provider Migration

- Conversational AI at `/api/ai-model` is cut over to GroqCloud using the
  existing provider-neutral conversation contract, `strict: false` JSON Schema
  mode, and runtime validation.
- Final itinerary generation at `/api/ai-itinerary` remains on OpenRouter
  pending separate validation and cutover work. OpenRouter configuration and
  rollback support remain in the repository.
- Groq conversational failures, including rate limits, continue through the
  existing deterministic conversation fallback. The route does not retry,
  double-send, or automatically fall back to OpenRouter.
- The application-level final-itinerary contract remains provider-neutral and
  unchanged. Groq strict final output uses a separate provider-specific wire
  schema with all properties required and application-optional values nullable.
- Groq wire output is normalized without mutation before the existing final
  runtime parser and duration validator. Provider/map canonical fields remain
  forbidden and are never removed by normalization to evade validation.
- Isolated Groq final validation does not authorize production cutover;
  `/api/ai-itinerary` remains on OpenRouter until a later evidence-backed
  decision.

## 2026 Final Itinerary Groq Cutover

- `/api/ai-itinerary` now defaults to GroqCloud. The previous OpenRouter route
  failed with HTTP 402 (`provider_error` -> 502), so final generation moved to
  the Groq path already used by `/api/ai-model`. OpenRouter remains available as
  an explicit rollback via `AI_ITINERARY_PROVIDER=openrouter`.
- Select the provider with the server-only `AI_ITINERARY_PROVIDER` variable
  (`groq` | `openrouter`, default `groq`). Do not implement automatic dual-send
  or cross-provider fallback; a failure on the selected provider is reported.
- Groq final generation uses `strict: false` with `groqFinalItineraryWireSchema`
  and an explicit JSON-only prompt. Evidence in Steps 4A.3 through 4A.4A showed
  strict mode intermittently returning HTTP 400 `json_validate_failed`
  (about 67% one-day success, a five-day failure), so strict mode is not used in
  production. This supersedes the earlier "isolated Groq validation does not
  authorize production cutover" note, based on the OpenRouter 402 outage.
- Runtime validation remains authoritative. The wire normalizer, the shared
  `parseFinalItineraryResponse`, and `validateItineraryDuration` still reject
  invalid payloads before the client sees them.
- `runGroqFinalItinerary` retries at most once, only for HTTP 400
  `json_validate_failed` without an exhaustion signal, invalid JSON, or schema
  validation failure. It never retries 401, 402, 429, timeout, abort, truncation,
  or empty output. Opt-in live harnesses pin `maxRetries: 0` to keep exact
  request counts.
- `GROQ_ITINERARY_MODEL` optionally overrides the model for final generation and
  falls back to `GROQ_MODEL`, so a higher-TPM model can be adopted without code
  changes.
- Keep the Groq completion budget at `min(4800, 1200 + 500 * durationDays)` for
  the Free Plan and ask for concise output on trips of five or more days.
- Map provider statuses to user-safe envelope codes: 402 -> 502
  `provider_billing_error`, 429 -> 429 `provider_rate_limited`, timeout/abort ->
  504 `provider_timeout`. Raw provider headers, keys, and bodies never reach the
  browser.
- The route declares `maxDuration = 60` and a 55-second deadline so Vercel never
  returns a platform timeout page for slow generations.
- Arcjet was removed earlier. `ARCJET_KEY` is unused and must not be referenced.


## 2026 Multi-Provider Pool & 10-Day Chunked Itinerary Engine

- Support up to 10-day trip generation reliably across free-tier LLM quotas by
  splitting `/create-trip` final generation into `POST /api/ai-itinerary/outline`
  (master summary, hotels, notes, and `1..N` day outlines) followed by
  sequential 1-to-2-day `POST /api/ai-itinerary/chunk` calls.
- Back both chunked routes with the server-only multi-provider execution pool in
  `lib/ai/provider-pool.ts`, auto-enabling configured providers from server
  environment variables (`gemini` + optional distinct `gemini-fallback` model
  bucket, `groq`, `openrouter`, `cloudflare`, `cohere`, and optional
  `huggingface`) using the existing `openai` SDK.
- Supersede the earlier single-provider no-fallback restriction specifically for
  pooled itinerary outline/chunk generation: `/outline` prefers `gemini` first
  and falls back across active pool slots, while `/chunk` rotates starting at
  `preferredSlotIndex = chunkIndex + 1` for round-robin load spreading with
  automatic single-pass fallback across active slots (never retrying the same
  slot twice in one pooled call, and stopping immediately if the caller
  `AbortSignal` aborts). Conversational `/api/ai-model` remains on Groq with its
  existing deterministic fallback, and legacy `/api/ai-itinerary` remains
  intact.
- Use `response_format: { type: "json_object" }` with markdown fence stripping
  for cross-provider compatibility while keeping runtime contract validation
  (`validateItineraryOutlineResponse`, `validateItineraryChunkResponse`,
  `parseFinalItineraryResponse`, and `validateItineraryDuration`) strictly
  authoritative and forbidding AI-invented coordinates, place IDs, image URLs,
  or ratings.
- Enforce the `1..10`-day duration cap cleanly at the `/create-trip` UI/flow and
  chunked route boundaries without altering `lib/ai/contract.ts`, Convex
  schemas, Geoapify enrichment, or Leaflet map contracts.
- Checkpoint `partialOutline`, `access`, and completed 2-day chunks in the
  Create Trip controller by confirmed-brief fingerprint so retrying after a
  transient failure resumes from the exact failed step and resets cleanly on
  brief edits or `Start Over`.
