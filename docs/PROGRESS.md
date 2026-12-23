# Progress

## Milestone Checklist

- [x] Milestone 00 - Read-only preflight
- [x] Milestone 01 - Next.js scaffold
- [x] Milestone 02 - Project governance and source of truth
- [x] Milestone 03 - UI foundation
- [x] Milestone 04 - Landing page
- [x] Milestone 05 - Route skeletons
- [x] Milestone 06 - Clerk authentication
- [x] Milestone 07 - Convex + Clerk auth bridge
- [x] Milestone 08 - Database schema and authorization
- [x] Milestone 09 - User profile sync
- [x] Milestone 10 - Create trip UI shell
- [x] Milestone 11 - Generative UI component mapping
- [x] Milestone 12 - AI contract and schema
- [x] Milestone 13 - OpenRouter server client
- [x] Milestone 14 - AI-driven conversation
- [x] Milestone 15 - AI itinerary generation
- [x] Milestone 16 - Save trip
- [x] Milestone 17 - View trip data page
- [x] Milestone 18 - Trip presentation components
- [x] Milestone 19 - My trips
- [x] Milestone 19A - Place provider migration: Google Places to Geoapify
- [x] Revised Prompt 20 - Geoapify server place adapter
- [x] Milestone 21 - Place enrichment in the UI
- [x] Milestone 22 - Former quota integration removed
- [x] Milestone 23 - Clerk Billing UI
- [x] Milestone 24 - Clerk Billing paid access
- [x] Milestone 24A - Map provider migration: Mapbox to Leaflet + OpenStreetMap
- [x] Milestone 25 - Leaflet interactive map
- [x] Milestone 26 - Leaflet markers and interaction
- [x] Milestone 27 - UX resilience
- [x] Milestone 28 - Security and privacy audit
- [x] Milestone 29 - Automated tests
- [x] Post-build Fix - Canonical place matching
- [x] Post-build Fix - External image URL enrichment
- [x] Prompt-03 - Map UX and route comprehension
- [x] UI Prompt-01 - Target design system foundation
- [x] UI Prompt-02 - App shell, header, navigation, and auth UI
- [x] UI Prompt-03 - Landing page hero, composer, suggestions, and preview
- [x] UI Prompt-04 - Create Trip controller extraction
- [x] UI Prompt-05 - Create Trip workspace shell, split layout, and panel architecture
- [x] UI Prompt-06 - Create Trip conversation controls and interaction polish
- [x] UI Prompt-12 - Pricing, auth surfaces, and secondary app states
- [x] UI Prompt-13 - Responsive, overflow, sticky, and breakpoint hardening
- [x] UI Prompt-14 - Final accessibility, performance, security, and visual QA
- [x] Image Bugfix-01 - Restore destination image rendering
- [x] Place Enrichment Bugfix-02 - Restore itinerary place enrichment
- [ ] Milestone 30 - Production readiness and Vercel deployment

## Place Enrichment Bugfix-02 - Restore Itinerary Place Enrichment

Completion pass:
- Traced saved-trip hotel and activity cards from generated itinerary fields
  through `buildHotelPlaceEnrichmentRequest`,
  `buildActivityPlaceEnrichmentRequest`, `usePlaceEnrichment`,
  `/api/place-enrichment`, the server-only Geoapify adapter, image resolution,
  `ExternalImageFrame`, and Leaflet map point creation.
- Confirmed destination cover images still use the working city lookup,
  approved Wikimedia URL-only resolver, exact trusted-host validator, and shared
  image frame from Image Bugfix-01.
- Reproduced the London-to-Paris hotel failures with real Geoapify diagnostics:
  Four Seasons returned a valid hotel POI on the primary query, while The Ritz
  primary query returned only a building/address candidate and needed a bounded
  name-plus-destination fallback to find the hotel POI.
- Added bounded server-side geocoding attempts for non-city lookups: original
  full semantic query first, then name plus destination, then address plus
  destination only if an address exists. Transient provider failures do not
  advance through fallback attempts.
- Improved matching normalization for accented provider text such as `Hôtel`
  and `Vendôme`, and added an explicit strong-address fallback gate that can
  accept a Geoapify building/address result only on the address fallback attempt.
- Preserved country filtering, destination proximity bias, local-distance
  rejection, category/type checks, and the rule that only accepted Geoapify
  results can become map points.
- Allowed hotels to use the existing approved Wikimedia resolver only through
  strict exact-place title matching after a canonical Geoapify match. Ambiguous
  hotel images still fall back to `Photo unavailable`.
- Kept coordinate confidence and image confidence independent; either one may
  succeed or fail without authorizing the other.
- Removed all temporary live diagnostic code before commit.

Verification:
- Focused tests passed for Geoapify matching/fallback behavior, route
  no-match/error semantics, external image validation, and strict Wikimedia
  image resolution.
- Temporary live diagnostics confirmed Four Seasons Hotel George V enriches as
  a verified Geoapify hotel point with an exact Wikimedia image and The Ritz
  Paris enriches as a probable Geoapify hotel point through the
  name-plus-destination fallback with an exact Wikimedia image.
- Rendered authenticated browser verification remained unavailable in this
  Codex environment; no final screenshot or pixel-parity claim was made.

Next:
- Production readiness can continue with restored itinerary-place enrichment
  and unchanged provider/security boundaries.

## Image Bugfix-01 - Restore Destination Image Rendering

Completion pass:
- Traced `/my-trips` destination cover images from Convex saved trip list data
  through `buildTripCardData`, `buildDestinationCoverEnrichmentRequest`,
  `usePlaceEnrichment`, `/api/place-enrichment`, Geoapify city enrichment,
  optional Wikimedia image resolution, external image normalization,
  `ExternalImageFrame`, and Next Image remote host configuration.
- Confirmed old and new saved trips use the same dynamic destination text for
  cover lookup, so existing trips do not need regeneration or data mutation.
- Reproduced the failing layer with temporary local diagnostics: real city
  enrichment for Paris and Barishal succeeded with verified Geoapify matches,
  but image resolution returned no attached image because Commons thumbnail
  URLs were rejected by the trusted-host validator.
- Confirmed Commons currently returns HTTPS image thumbnails from the exact
  host `thumb.wikimedia.org` under the Wikimedia thumbnail path and that a
  representative Paris thumbnail responded with HTTP 200 and `image/jpeg`.
- Added `thumb.wikimedia.org` to the exact trusted external image host list and
  aligned `next.config.ts` image `remotePatterns` with that same host.
- Preserved `upload.wikimedia.org`, HTTPS-only validation, source/kind/alt
  validation, `ExternalImageFrame`, fallback behavior, and rejection of
  lookalike/untrusted hosts.
- Added focused regression tests for trusted Wikimedia thumbnail URLs,
  continued rejection of unsupported hosts, and Next image host alignment.
- Removed all temporary diagnostic code before commit.

Verification:
- Focused image tests passed for external image validation, Wikimedia image
  resolution, and Geoapify image normalization.
- Temporary live diagnostics after the fix confirmed Paris and Barishal produce
  representative Wikimedia images from `thumb.wikimedia.org`, pass URL
  validation, and return HTTP 200 image content.
- Authenticated rendered `/my-trips` browser verification remained unavailable
  in this Codex environment; no final rendered screenshot claim was made.
- Automated checks for this bugfix are recorded in the implementation report.

Next:
- Production readiness can continue with the restored destination image
  pipeline and unchanged image-safety boundary.

## UI Prompt-14 - Final Accessibility, Performance, Security, and Visual QA

Completion pass:
- Performed the final source/static QA pass across `/`, `/pricing`,
  `/sign-in`, `/sign-up`, root not-found, `/create-trip`, `/my-trips`,
  `/view-trip/[tripId]`, and their important loading, error, empty,
  unavailable, quota, generation, save, image fallback, and map states.
- Inspected all 13 target screenshots in `UI's ss` as the final visual
  reference set and mapped them to landing, Create Trip states, generated
  itinerary/detail, provider-specific map references, My Trips, and saved-trip
  split states.
- Fixed mobile navigation focus restoration so selecting a menu link closes the
  panel and returns focus to the trigger instead of leaving focus on removed
  menu content.
- Fixed route-level state semantics by letting `AppStatePanel` render real
  heading elements and using `h1` for root not-found and saved-trip
  loading/unavailable states.
- Exposed busy `AppStatePanel` instances as status regions while keeping their
  textual loading message visible.
- Suppressed browser-default outlines on programmatically focused saved-trip
  hotel/activity cards; the existing map-focus ring remains the visual selected
  state.
- Re-audited form labels, `aria-invalid`, `aria-describedby`,
  `aria-pressed`, disabled controls, focus rings, live status messages, reduced
  motion handling, touch targets, and image alt/fallback behavior.
- Re-audited Leaflet lifecycle and confirmed one map instance, one app-owned
  OSM tile layer, marker layer cleanup, listener cleanup, animation-frame
  cleanup, `map.remove()`, DOM-built popups, and reduced-motion map focus.
- Re-audited provider/security boundaries and confirmed Geoapify remains
  server-only/canonical, Leaflet receives only normalized accepted coordinates,
  OpenStreetMap tiles remain application-controlled with visible attribution,
  and no Mapbox/Google/MapLibre/Cesium runtime package or import exists.
- Re-audited Clerk auth, Clerk Billing, Arcjet quota, OpenRouter AI contracts,
  Convex owner-scoped trip access, save idempotency, and persisted trip
  navigation without changing those contracts.
- Removed no broad historical code. Existing unrendered reusable UI artifacts
  were left in place unless they were proven direct defects.

Verification:
- HTTP smoke checks returned HTML 200 for `/`, `/pricing`, `/sign-in`, and
  `/sign-up`; signed-out `/create-trip`, `/my-trips`, and
  `/view-trip/sample-trip-123` returned Clerk sign-in redirects; a missing root
  route returned 404.
- Browser automation remained unavailable because the required browser
  JavaScript execution hook was not exposed and Playwright/Puppeteer are not
  installed locally. No final pixel-parity claim was made.
- Static warning searches found no `@ts-ignore`, broad handwritten `any`,
  unsafe HTML injection, fake `href="#"`, production screenshot references, or
  committed localhost runtime dependencies in active app code.
- Existing sanitized `console.warn` diagnostics are development-only and were
  reviewed as non-secret logging.
- Automated checks for this milestone are recorded in the implementation
  report.

Next:
- Optional UI Prompt-15 is not recommended for production readiness. The UI
  redesign should move to production-readiness/deployment work instead of
  adding motion.

## UI Prompt-13 - Responsive, Overflow, Sticky, and Breakpoint Hardening

Completion pass:
- Audited the implemented UI routes and secondary states for responsive risks:
  `/`, `/pricing`, `/sign-in`, `/sign-up`, root not-found, `/create-trip`,
  `/my-trips`, `/view-trip/[tripId]`, loading, error, unavailable,
  account-sync, empty, generation, quota, and retry states.
- Moved the shared desktop header navigation from `md` to `lg` so tablet widths
  use the mobile menu before centered links and Clerk-aware actions collide.
- Tightened the landing hero, composer, suggestion chips, and product preview
  at narrow mobile widths while preserving the existing `/create-trip`
  navigation-only landing contract.
- Moved the Create Trip split workspace to `xl` and reduced desktop bounded
  heights so 1024px and 1180px widths stay stacked and short desktop windows
  such as 1280x650 avoid oversized panel minimums.
- Preserved Create Trip controller orchestration, AI request contracts,
  quota/access states, save idempotency, post-save navigation, and generated
  itinerary state transitions.
- Added long-content wrapping and `min-w-0` guards to generated itinerary,
  map, and saved-trip presentation surfaces for long locations, hotel names,
  activity titles, and route labels.
- Reduced sticky saved-trip map heights and stop-summary bounds so the map fits
  better below the sticky app header on intermediate and short desktop
  viewports.
- Kept the saved-trip CSS split and `View on Map` JavaScript behavior aligned
  at 1280px / `xl`; mobile and tablet maps remain in normal document flow.
- Improved shared default and large button touch targets without changing
  compact explicit button sizes or component APIs.
- Did not change Clerk auth, Clerk Billing, Convex data access, ownership
  rules, OpenRouter contracts, Arcjet quota logic, Geoapify enrichment,
  Leaflet provider/lifecycle, OpenStreetMap tiles, routes, schemas,
  dependencies, or environment handling.

Verification:
- Source-level responsive QA used the UI-13 viewport matrix:
  360x800, 390x844, 430x932, 768x1024, 900x800, 1024x768, 1180x820,
  1280x650, 1280x800, 1440x900, and 1600x1000.
- Rendered browser automation was unavailable in this Codex environment after
  the browser skill setup path, tool discovery for the required browser runner,
  and local Playwright/Puppeteer checks.
- Automated checks for this milestone are recorded in the implementation
  report.

Next:
- UI Prompt-14 can continue from the hardened responsive breakpoints without
  changing the functional architecture established by earlier milestones.

## UI Prompt-06 - Create Trip Conversation Controls and Interaction Polish

Completion pass:
- Refined the Create Trip conversation panel header, assistant/user bubbles,
  existing conversational loading indicator, and reset action while preserving
  the UI-05 workspace structure.
- Redesigned source and destination selectors as polished input surfaces with
  travel/location icons, larger inputs, accessible labels, and unchanged submit
  callbacks.
- Added one presentational `SelectionCard` primitive for budget and traveler
  options using native buttons, `aria-pressed`, focus rings, soft icon surfaces,
  and orange-tinted selected states.
- Redesigned every supported traveler domain option: `solo`, `couple`,
  `family`, `friends`, and `business`; the group size contract remains 1 to 20.
- Redesigned budget options with target-inspired presentation labels:
  `budget` -> Cheap, `mid-range` -> Moderate, and `premium` -> Luxury. The
  submitted canonical values remain unchanged.
- Redesigned duration into a centered stepper with accessible decrease/increase
  controls, editable numeric entry, and preserved 1 to 30 validation.
- Refined the review/confirm surface, safe unknown-selector fallback, quota
  notice, and final-generation loading status without redesigning generated
  itinerary cards.
- Did not change controller orchestration, selector values, requirement enums,
  validation rules, AI request bodies, API routes, save behavior, auth, quota,
  billing, Convex, Geoapify, Leaflet, or navigation.
- Added concise reusable conversation/selection-card rules to
  `docs/UI_REDESIGN.md`.

Verification:
- `npm test` passed with 9 test files, 85 tests passed, and 2 skipped live
  smoke guards.
- `npm run lint` passed.
- `npx tsc --noEmit` passed.
- `npm run build` passed.
- Rendered browser automation was unavailable in this Codex environment after
  the browser skill setup path, tool discovery for the required browser runner,
  and local Playwright/Puppeteer checks.

Next:
- UI Prompt-07 can continue with the next scoped visual milestone without
  changing the Create Trip controller contract.

## UI Prompt-05 - Create Trip Workspace Shell, Split Layout, and Panel Architecture

Completion pass:
- Recomposed `/create-trip` as an app-like workspace under the existing global
  header instead of a conventional page heading plus card stack.
- Changed the desktop Create Trip composition to a viewport-aware split layout
  using an approximately 40/60 conversation-to-context ratio with aligned panel
  heights.
- Rebuilt the left conversation panel as a large rounded workspace with a
  header, internally scrollable conversation thread, bounded current-control
  region, and footer reset action.
- Rebuilt the right side as a visually dominant trip context workspace that
  preserves source, destination, duration, budget, and traveler brief fields
  from existing requirements state.
- Used only a presentational map-inspired route surface before saved-trip
  enrichment; no coordinates are fabricated and no Leaflet, Geoapify, Mapbox,
  or external map request is introduced in Create Trip.
- Kept `useCreateTripController()` as the single orchestration source and did
  not change AI request bodies, final generation, save behavior, auth, quota,
  billing, Convex, Geoapify, Leaflet, or route protection.
- Added concise reusable Create Trip workspace guidance to
  `docs/UI_REDESIGN.md`.

Verification:
- `npm test` passed with 9 test files, 85 tests passed, and 2 skipped live
  smoke guards.
- `npm run lint` passed.
- `npx tsc --noEmit` passed.
- `npm run build` passed.
- Rendered browser automation was unavailable in this Codex environment after
  the browser skill setup path, tool discovery for the required browser runner,
  and local Playwright/Puppeteer checks.

Next:
- UI Prompt-06 can redesign the detailed selector controls, traveler/budget
  cards, duration input, chat bubble details, and selected-control states within
  the new workspace structure.

## UI Prompt-04 - Create Trip Controller Extraction

Completion pass:
- Extracted Create Trip orchestration into `useCreateTripController()` so
  `CreateTripShell` primarily composes the current layout and presentation
  components.
- Preserved the existing pure reducer, requirement normalization, validation,
  selector progression, message shaping, and final-requirements helpers in
  `create-trip-flow.ts`.
- Preserved the conversational AI client contract exactly:
  `POST /api/ai-model` with `{ messages, requirements }`.
- Preserved the final itinerary client contract exactly:
  `POST /api/ai-itinerary` with `{ requirements }`.
- Preserved AbortController refs, request sequence guards, final-generation
  duplicate guards, unmount cleanup, reset abort behavior, save request-key
  idempotency, Convex save args, and `/view-trip/${tripId}` navigation after
  successful save.
- Did not change Create Trip visual layout, selectors, API routes, Convex
  functions, auth/proxy behavior, quota, billing, Geoapify, Leaflet, or trip
  schemas.
- Documented the Create Trip controller boundary in `docs/UI_REDESIGN.md`.

Verification:
- `npm test` passed with 9 test files, 85 tests passed, and 2 skipped live
  smoke guards.
- `npm run lint` passed.
- `npx tsc --noEmit` passed.
- `npm run build` passed.
- Unauthenticated `/create-trip` route smoke still returned Clerk signed-out
  redirect status.
- Rendered browser automation was unavailable in this Codex environment after
  browser-tool discovery and local Playwright/Puppeteer checks.

Next:
- UI Prompt-05 can visually recompose the Create Trip workspace through the
  controller boundary without editing AI/save orchestration.

## UI Prompt-03 - Landing Page Hero, Composer, Suggestions, and Preview

Completion pass:
- Rebuilt the public `/` landing composition around the target hierarchy:
  shared header, centered hero, concise factual copy, large trip prompt
  composer, quick suggestion chips, see-how-it-works affordance, static product
  preview, supporting how-it-works section, and footer.
- Added `TripPromptComposer` as a small client component for local textarea and
  suggestion-chip state only.
- Composer submission navigates to `/create-trip` and relies on existing Clerk
  route protection; it does not call AI routes, consume quota, save trips, or
  pass an invented prefill query contract.
- Suggestion chips populate the local composer text without calling APIs.
- Rebuilt `ProductPreview` as a static/presentational workspace preview using
  app tokens, lucide icons, and an existing local landing image asset.
- Simplified `HowItWorks` into factual product steps and moved it below the
  product preview.
- Removed `PopularDestinations` from the rendered home page without deleting
  its reusable component file.
- Added reusable landing guidance to `docs/UI_REDESIGN.md`.

Verification:
- `npm test` passed with 9 test files, 85 tests passed, and 2 skipped live
  smoke guards.
- `npm run lint` passed.
- `npx tsc --noEmit` passed.
- `npm run build` passed.
- Rendered browser automation was unavailable in this Codex environment after
  browser-tool discovery and local Playwright/Puppeteer checks.

Next:
- UI Prompt-04 can continue with the next scoped redesign milestone.

## UI Prompt-02 - App Shell, Header, Navigation, and Auth UI

Completion pass:
- Added a reusable `BrandLogo` with a project-owned orange travel mark and
  accessible home link.
- Added a shared `HeaderShell` used by both public and authenticated layouts so
  the product header keeps one visual language.
- Reworked public navigation to use real routes only: Home and Pricing.
- Reworked authenticated navigation to share the same shell, with Clerk-aware
  contextual actions for My Trips or Create New trip.
- Preserved Clerk `Show` and `UserButton` behavior; no custom auth system,
  auth protection, or user-data exposure changes were introduced.
- Added keyboard-accessible mobile navigation with explicit open/close state,
  `aria-expanded`, a bounded panel, route links, and mobile auth controls.
- Added `lucide-react` intentionally for the mobile menu and close icons.
- Documented the reusable header/navigation rule in `docs/UI_REDESIGN.md`.

Verification:
- `npm test` passed with 9 test files, 85 tests passed, and 2 skipped live
  smoke guards.
- `npm run lint` passed.
- `npx tsc --noEmit` passed.
- `npm run build` passed.
- Rendered browser automation was unavailable in this Codex environment after
  browser-tool discovery and local Playwright/Puppeteer checks.

Next:
- UI Prompt-03 can begin the next scoped page-level redesign using the shared
  header and UI-01 token foundation.

## UI Prompt-01 - Target Design System Foundation

Completion pass:
- Added `docs/UI_REDESIGN.md` as the persistent source of truth for UI
  redesign tokens, primitive guidance, and architecture boundaries.
- Switched the primary app font from Geist Sans to Poppins through
  `next/font/google`, while retaining Geist Mono for monospace usage.
- Replaced the grayscale-only theme base with compact light-first tokens for
  brand orange, warm neutral surfaces, semantic success/rating/info colors,
  dark-mode equivalents, target-like radius levels, and restrained shadows.
- Broadened the shared app container max-width strategy while preserving
  centered responsive padding.
- Refined Button, Card, Input, and Badge styling without removing existing
  variant names, size names, Base UI usage, or focus-visible accessibility.
- Added the UI redesign rule to `AGENTS.md`.
- Preserved feature behavior and architecture; no auth, Convex, AI, map,
  provider, billing, route, or data-model logic changed.

Verification:
- `npm test` passed with 9 test files, 85 tests passed, and 2 skipped live
  smoke guards.
- `npm run lint` passed.
- `npx tsc --noEmit` passed.
- `npm run build` passed.
- Rendered browser automation was unavailable in this Codex environment after
  the browser skill setup path and local Playwright/Puppeteer checks.

Next:
- UI Prompt-02 can apply these shared tokens to the first page-level redesign
  target without changing functional/security architecture.

## Prompt-03 - Map UX and Route Comprehension

Completion pass:
- Added a normalized `TripMapPoint` map model derived from accepted
  provider-neutral place enrichment, not raw Geoapify JSON.
- Added explicit origin and destination city-level map lookups so Dhaka and
  Sylhet are represented as first-class journey points.
- Kept map points limited to accepted canonical provider coordinates with
  verified/probable match status; rejected, no-confident-match, invalid, and
  outlier points do not become markers.
- Added outlier protection before bounds calculation so distant incorrect
  coordinates cannot expand the Dhaka to Sylhet map to a world-scale view.
- Added journey header, visible marker semantics, responsive legend, Mapped
  Journey stop summary, DOM-safe popups, approximate connection line labeling,
  and map/card focus interaction.
- Reverted the geographically misleading large marker-displacement experiment.
  Current collision handling keeps markers at true canonical coordinates,
  prioritizes focused marker, destination, start, then itinerary stops, and can
  temporarily suppress lower-priority colliding itinerary markers at wide zoom.
- Authenticated visual map smoke was performed manually by the user because
  browser automation was unavailable.

Manual verification:
- Dhaka to Sylhet viewport: PASS.
- Start/destination semantics: PASS.
- Ratargul marker: PASS.
- Card to map focus: PASS.
- Generic activity marker safety: PASS.
- Unmatched hotel marker safety: PASS.
- Duplicate marker/navigation behavior: PASS.
- Mobile map layout: PASS.
- Attribution: PASS.
- Console/network stability: PASS.

Automated verification:
- `npm test` passed with 9 test files, 70 tests passed, and 2 skipped live
  smoke guards.
- `npm run lint` passed.
- `npx tsc --noEmit` passed.
- `npm run build` passed.

## Post-build Fix - External Image URL Enrichment

Completion pass:
- Added a provider-neutral image resolver boundary with `resolvePlaceImage`,
  `resolveDestinationImage`, and `resolveRepresentativeImage`.
- Added Wikimedia Commons as the approved secondary URL-only image provider
  using the MediaWiki Action API and `imageinfo` metadata.
- Preserved Geoapify as the canonical place identity/coordinate source and
  kept Geoapify Place Details image data first priority when valid.
- Kept secondary exact-place images restricted to accepted non-hotel canonical
  places with strong Wikimedia title/object-name association.
- Kept hotels out of secondary exact-image lookup; canonical hotels use valid
  Geoapify exact images or fallback UI.
- Narrowed renderable external image hosts to `upload.wikimedia.org`.
- Preserved Wikimedia source page and license metadata when supplied.
- Added live Wikimedia and full adapter smoke tests. Safe live outcomes:
  Sylhet resolved to a representative Wikimedia image; Ratargul Swamp Forest
  resolved to an exact-place Wikimedia image; Hotel Supreme had no secondary
  image result.
- Authenticated UI smoke was performed manually by the user because browser
  automation was unavailable.
- My Trips Sylhet representative Wikimedia cover was manually verified.
- View Trip Ratargul exact-place image was manually verified.
- Unmatched hotel image safety was manually verified for Hotel Supreme and
  Hotel Palash.
- Generic activity fallback safety was manually verified.
- Browser console and network/request stability were manually verified.

Changed:
- Added an app-level `ExternalImage` contract with explicit `exact_place` and
  `representative` image semantics, required alt text, optional attribution,
  and HTTPS plus host-family validation.
- Wired Geoapify Place Details `wiki_and_media.image` through the shared image
  contract. City lookups produce representative destination images; accepted
  hotel/POI lookups produce exact-place images when provider media is valid.
- Added a reusable `ExternalImageFrame` using Next Image for successful media,
  a loading skeleton while enrichment is pending, and a polished neutral
  fallback for missing, rejected, or broken images.
- Replaced My Trips destination card placeholders with cached destination-cover
  enrichment requests.
- Replaced activity-card image placeholders with canonical place images when a
  specific accepted place supplies media, otherwise the shared fallback.
- Kept generic activities out of canonical POI image lookup and retained
  fallback visuals for them.
- Fixed the Strict Mode shared-cache abort issue so a component remount cannot
  poison a cached destination-cover enrichment request with a cancelled promise.
- Added a narrow title-derived lookup path for specific place activities such
  as `Visit Ratargul Swamp Forest`, while keeping transport, meal, rest,
  shopping, multi-place, and optional activity titles out of exact-place
  enrichment.
- Returned expected no-confident-match place lookups as typed successful
  no-match responses instead of HTTP 404 errors, so unmatched hotels and
  activities render fallback UI without red console noise.
- Kept Convex unchanged; no image URLs, image files, base64, blobs, or bytes are
  stored in the database.
- Added a narrow Next Image remote pattern for Wikimedia upload URLs to match
  the application URL validator.
- Added image-policy and Geoapify image regression tests for valid destination,
  missing destination media, valid hotel exact images, invalid HTTP URLs,
  unsupported hosts, broken-load fallback mode, generic activities, and repeated
  My Trips cover lookup cache keys.

Verification:
- Live Geoapify media probe used safe diagnostics only. Sylhet destination and
  Ratargul returned no image; Eiffel Tower returned a language Wikipedia host;
  Louvre Museum returned `upload.wikimedia.org`.
- Live Wikimedia smoke passed with safe diagnostics only.
- Live Geoapify adapter smoke passed with secondary Wikimedia image fallback
  for Sylhet and Ratargul.
- Manual authenticated UI verification passed for My Trips Sylhet cover,
  Ratargul exact-place image, unmatched hotel safety, generic activity fallback
  safety, browser console, and network/request stability.
- `npm test` passed with 9 test files, 62 tests passed, and 2 skipped live
  smoke guards.
- `npm run lint` passed.
- `npx tsc --noEmit` passed.
- `npm run build` passed.

## Post-build Fix - Canonical Place Matching

Completion pass:
- Exported and documented `LOCAL_POI_MAX_DISTANCE_METERS` as the named
  destination-local POI distance gate.
- Tightened hotel name matching so generic lodging words such as "hotel" do
  not allow unrelated hotel candidates to become canonical.
- Added automated coverage for the required Ratargul, Sylhet city, Hotel
  Supreme, Hotel Palash, wrong-country, generic activity, category/type, local
  distance-boundary, destination-context propagation, and map-status filtering
  cases.
- Added a skipped-by-default live Geoapify smoke test for Dhaka to Sylhet that
  runs only when `GEOAPIFY_LIVE_SMOKE=1`.
- Ran the live smoke test with the server-only Geoapify key loaded from local
  environment. Safe observed outcomes: Sylhet resolved in Bangladesh as
  `verified`; Ratargul Swamp Forest resolved in Sylhet, Bangladesh as
  `verified`; Hotel Supreme and Hotel Palash returned
  `no_confident_match`.

Changed:
- Added safe match metadata to the normalized place-enrichment contract:
  `matchStatus`, `matchScore`, and `matchedQuery`.
- Extended internal place-enrichment requests with lookup kind, area, and
  optional country context without changing the Convex schema.
- Updated the Geoapify server adapter to resolve destination city context when
  available, request a small candidate set, use supported `type`, `filter`,
  `bias`, and `limit` parameters, and rank candidates before accepting one.
- Added conservative candidate rejection for unrelated hotel results,
  mismatched country/geography, weak name matches, and generic activity text.
- Updated hotel and map lookup requests to include hotel area context and
  explicit lookup kinds.
- Skipped canonical lookups for generic activity text such as local meals,
  check-in, free time, and transfers.
- Updated map input normalization to require an accepted match status before a
  place can generate a marker.
- Added a Dhaka to Sylhet, 3-day smoke-style unit fixture that rejects a North
  American local candidate and keeps the remaining marker inside Sylhet-area
  coordinates.
- Documented the stricter matching contract in architecture and decisions.

Commands run:
- `npx tsc --noEmit`
- `npm test`
- `npm run lint`
- `npm run build`
- `GEOAPIFY_LIVE_SMOKE=1 node --env-file=.env.local ./node_modules/vitest/vitest.mjs run tests/live-geoapify-smoke.test.ts --reporter=verbose`

Results:
- `npm test` passed with 5 test files, 42 tests passed, and 1 skipped live
  smoke guard.
- `npm run lint` passed.
- `npx tsc --noEmit` passed.
- `npm run build` passed.
- Live Geoapify Dhaka to Sylhet smoke passed with safe provider diagnostics
  only and no key or provider URL output.

Open issues:
- Geoapify images and `/my-trips` cover images remain intentionally unchanged.
- Destination country is strongest when supplied or when provider destination
  geocoding returns a country code. A later milestone can collect structured
  country context in the trip brief.

## Milestone 00 - Read-only Preflight

Changed:
- Inspected the starting repository state without changing files.

Results:
- Repository was a clean Git repo with only `.gitattributes` tracked.
- No initialized app or unrelated project code was detected.
- Node.js satisfied the current Next.js minimum.

## Milestone 01 - Next.js Scaffold

Changed:
- Scaffolded a Next.js App Router application with TypeScript, Tailwind CSS, ESLint, and npm.
- Replaced default demo page content with a minimal compiling landing shell.
- Added local command documentation to `README.md`.

Results:
- `npm install` completed, audited 360 packages, and reported 0 vulnerabilities.
- `npm run lint` passed.
- `npm run build` passed with Next.js 16.3.2.

Open issues:
- npm reported an allow-scripts review warning for `unrs-resolver`; no action was taken.
- Future Clerk route interception should use `proxy.ts` because this project is on Next.js 16.

## Milestone 02 - Project Governance and Source of Truth

Changed:
- Replaced scaffold agent guidance with project governance in `AGENTS.md`.
- Added persistent product, architecture, decision, and environment documentation.
- Rebuilt this progress file as the milestone source of truth.

Commands run:
- `git status --porcelain=v1 --branch`
- `rg --files -uu -g '!.git' -g '!node_modules' -g '!.next'`
- `npm run lint`
- `npm run build`

Results:
- `npm run lint` passed.
- `npm run build` passed with Next.js 16.3.2.

Open issues:
- None currently known.

Next milestone:
- Milestone 03

## Milestone 03 - UI Foundation

Changed:
- Initialized shadcn/ui with the current CLI for the existing Next.js and Tailwind CSS v4 project.
- Added only the `button`, `card`, `input`, and `badge` UI primitives.
- Added `components/app-container.tsx` for shared page width and padding.
- Added app-level CSS vocabulary for page containers, section spacing, card radius, muted text, and focus-visible rings.
- Kept the home page minimal and server-rendered.
- Set `agentRules: false` in `next.config.ts` so `next dev` preserves the concise project `AGENTS.md`.
- Removed `tw-animate-css` and `lucide-react` after shadcn setup because no selected primitive requires them in this milestone.

Commands run:
- `git status --porcelain=v1 --branch`
- `rg --files -uu -g '!.git' -g '!node_modules' -g '!.next'`
- `npx shadcn@latest init --help`
- `npx shadcn@latest init --defaults --no-monorepo`
- `npx shadcn@latest add card input badge`
- `npm uninstall tw-animate-css`
- `npm uninstall lucide-react`
- `rg 'use client|lucide|tw-animate|@clerk|convex|openai|openrouter|mapbox|google' -n . -g '!node_modules' -g '!.git' -g '!.next'`
- `npm run lint`
- `npm run build`
- `npm run dev`
- `curl -sS -I http://localhost:3000`
- `curl -sS http://localhost:3000`

Results:
- `npm run lint` passed.
- `npm run build` passed with Next.js 16.3.2.
- Local dev render returned HTTP 200 and included the expected minimal home page content.
- No app-authored `"use client"` directives were introduced.
- No Clerk, Convex, AI, Arcjet, Google Places, Mapbox, billing, Magic UI, or Aceternity packages were added.

Open issues:
- Browser console inspection was limited because the browser plugin's required Node execution tool was not exposed in this session. The app was verified with server render, dev logs, lint, build, and absence of app-authored client components.

Next milestone:
- Milestone 04

## Milestone 04 - Landing Page

Changed:
- Replaced the minimal home page with a public landing page shell.
- Added server-rendered landing components for the header, hero, how-it-works section, destination grid, product preview placeholder, and footer.
- Added local generated destination images under `public/landing/`.
- Linked the primary Create Trip CTA to `/create-trip` without implementing that route.
- Kept the page static with no authentication, database, AI, Arcjet, Google Places, Mapbox, billing, Magic UI, or Aceternity integration.
- Added explicit border-box base styling to prevent mobile width overflow.

Commands run:
- `git status --porcelain=v1 --branch`
- `rg --files -uu -g '!.git' -g '!node_modules' -g '!.next'`
- `sips -g pixelWidth -g pixelHeight`
- `magick ... -crop ...`
- `npm run lint`
- `npm run build`
- `npm run start`
- Headless Chrome desktop screenshot at `1440px`
- Headless Chrome emulated mobile screenshots at `390px`

Results:
- `npm run lint` passed.
- `npm run build` passed with Next.js 16.3.2.
- Desktop production screenshot looked coherent.
- Emulated mobile viewport reported `scrollWidth` equal to `clientWidth` at 390px.
- Mobile production screenshots covered the hero, destination cards, product preview, and footer without text overlap or horizontal overflow.

Open issues:
- None currently known.

Next milestone:
- Milestone 05

## Milestone 05 - Route Skeletons

Changed:
- Added placeholder route pages for `/create-trip`, `/my-trips`, `/pricing`, and `/view-trip/[tripId]`.
- Added a shared app route-group layout for trip-related routes without enforcing authentication.
- Updated public header and footer navigation to point at real route boundaries.
- Read the dynamic trip route `tripId` from async App Router `params` and displayed it as placeholder content.

Commands run:
- `git status --short --branch`
- `rg --files -g '!node_modules' -g '!.next'`
- `npm run lint`
- `rg 'use client|@clerk|convex|openai|openrouter|mapbox|google' app components docs package.json -n`
- `npm run build`
- `npm run start`
- `curl -sS -o /tmp/ai-trip-create-trip.html -w '/create-trip %{http_code}\n' http://localhost:3000/create-trip`
- `curl -sS -o /tmp/ai-trip-my-trips.html -w '/my-trips %{http_code}\n' http://localhost:3000/my-trips`
- `curl -sS -o /tmp/ai-trip-pricing.html -w '/pricing %{http_code}\n' http://localhost:3000/pricing`
- `curl -sS -o /tmp/ai-trip-view-trip.html -w '/view-trip/sample-trip-123 %{http_code}\n' http://localhost:3000/view-trip/sample-trip-123`
- `rg -q 'Create Trip' /tmp/ai-trip-create-trip.html && rg -q 'Planned inputs' /tmp/ai-trip-create-trip.html`
- `rg -q 'My Trips' /tmp/ai-trip-my-trips.html && rg -q 'No saved trips yet' /tmp/ai-trip-my-trips.html`
- `rg -q 'Pricing' /tmp/ai-trip-pricing.html && rg -q 'Free access' /tmp/ai-trip-pricing.html && rg -q 'Paid access' /tmp/ai-trip-pricing.html`
- `rg -q 'sample-trip-123' /tmp/ai-trip-view-trip.html && rg -q 'Dynamic route placeholder' /tmp/ai-trip-view-trip.html`

Results:
- `npm run lint` passed.
- `npm run build` passed with Next.js 16.3.2.
- Production route visits returned HTTP 200 for `/create-trip`, `/my-trips`, `/pricing`, and `/view-trip/sample-trip-123`.
- Placeholder content was present in each visited route.
- No Clerk, Convex, AI, Arcjet, Google Places, Mapbox, billing, loading, or data-fetching behavior was implemented.

Open issues:
- In-app browser automation was unavailable because the required Node browser-control tool was not exposed in this session, so route visits were verified through the local production server and direct HTTP requests.
- The next prompt should confirm whether the shifted milestone order keeps authentication as Milestone 06.

Next milestone:
- Milestone 06

## Milestone 06 - Clerk Authentication

Changed:
- Installed `@clerk/nextjs` 7.8.0.
- Wrapped the App Router root with `ClerkProvider` inside `body`.
- Added Next.js 16 request interception with root-level `proxy.ts` and `clerkMiddleware()`.
- Added public Clerk component routes at `/sign-in` and `/sign-up`.
- Added shared auth controls that render signed-out sign-in/create-trip CTAs and signed-in `UserButton` without rendering user identifiers.
- Protected `/create-trip`, `/my-trips`, and `/view-trip/[tripId]` with server-side `auth.protect()`.
- Kept `/pricing` public and recorded that decision in `docs/DECISIONS.md`.
- Added a simple authenticated status check on `/create-trip` that does not expose user data.
- Updated `docs/ENVIRONMENT.md` with Clerk custom auth route variable names only.

Commands run:
- `git status --short --branch`
- `find app components lib -maxdepth 4 -type f | sort`
- `find . -maxdepth 2 -name '.env*' -type f | sort`
- `npm install @clerk/nextjs`
- `node -p "require('./package.json').dependencies['@clerk/nextjs']"`
- `rg "export .*ClerkProvider|export .*Show|export .*SignIn|export .*SignUp|export .*UserButton" node_modules/@clerk/nextjs -n --glob '*.d.ts'`
- `rg "clerkMiddleware|auth\\.protect|function auth|declare const auth" node_modules/@clerk/nextjs -n --glob '*.d.ts'`
- `node -e "for (const name of ['NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY','CLERK_SECRET_KEY','NEXT_PUBLIC_CLERK_SIGN_IN_URL','NEXT_PUBLIC_CLERK_SIGN_UP_URL','NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL','NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL']) console.log(name + '=' + (process.env[name] ? 'present' : 'missing'))"`
- `npm run lint`
- `npm run build`
- `npm run start`
- `curl -sS -o /tmp/auth-home.html -w '/ %{http_code}\n' http://localhost:3000/`
- `curl -sS -o /tmp/auth-pricing.html -w '/pricing %{http_code}\n' http://localhost:3000/pricing`
- `curl -sS -o /tmp/auth-sign-in.html -w '/sign-in %{http_code}\n' http://localhost:3000/sign-in`
- `curl -sS -o /tmp/auth-sign-up.html -w '/sign-up %{http_code}\n' http://localhost:3000/sign-up`
- `curl -sS -o /tmp/auth-create-trip.html -D /tmp/auth-create-trip.headers -w '/create-trip %{http_code}\n' http://localhost:3000/create-trip`
- `curl -sS -o /tmp/auth-my-trips.html -D /tmp/auth-my-trips.headers -w '/my-trips %{http_code}\n' http://localhost:3000/my-trips`
- `curl -sS -o /tmp/auth-view-trip.html -D /tmp/auth-view-trip.headers -w '/view-trip/sample-trip-123 %{http_code}\n' http://localhost:3000/view-trip/sample-trip-123`
- `rg "userId|currentUser|emailAddress|firstName|lastName" app components -n`
- `rg "@clerk|convex|openai|openrouter|mapbox|google|@clerk/ui" package.json app components proxy.ts docs -n`
- `git status --short --branch`
- `node -e "... verified required Clerk variable names are present without printing values ..."`
- `npm run lint`
- `npm run build`
- `npm run start`
- `curl -sS -o /tmp/m06-home.html -w '/ %{http_code}\n' http://localhost:3000/`
- `curl -sS -o /tmp/m06-pricing.html -w '/pricing %{http_code}\n' http://localhost:3000/pricing`
- `curl -sS -o /tmp/m06-sign-in.html -w '/sign-in %{http_code}\n' http://localhost:3000/sign-in`
- `curl -sS -o /tmp/m06-sign-up.html -w '/sign-up %{http_code}\n' http://localhost:3000/sign-up`
- `curl -sS -o /tmp/m06-create-trip.html -D /tmp/m06-create-trip.headers -w '/create-trip %{http_code}\n' http://localhost:3000/create-trip`
- `curl -sS -o /tmp/m06-my-trips.html -D /tmp/m06-my-trips.headers -w '/my-trips %{http_code}\n' http://localhost:3000/my-trips`
- `curl -sS -o /tmp/m06-view-trip.html -D /tmp/m06-view-trip.headers -w '/view-trip/sample-trip-123 %{http_code}\n' http://localhost:3000/view-trip/sample-trip-123`
- `awk 'BEGIN{IGNORECASE=1} /^location:/{...}' /tmp/m06-create-trip.headers /tmp/m06-my-trips.headers /tmp/m06-view-trip.headers`
- `rg -q 'AI Trip Planner|Create Trip' /tmp/m06-home.html`
- `rg -q 'Pricing|Free access|Paid access' /tmp/m06-pricing.html`
- `rg -q 'Sign in|Sign up|clerk|Clerk' /tmp/m06-sign-in.html`
- `rg -q 'Sign up|Sign in|clerk|Clerk' /tmp/m06-sign-up.html`

Results:
- `npm install @clerk/nextjs` completed, audited 609 packages, and reported 0 vulnerabilities.
- `npm run lint` passed.
- `npm run build` passed with Next.js 16.3.2.
- Required Clerk variable names are present in `.env.local`; values were not printed.
- Production runtime no longer fails on missing Clerk configuration.
- Public routes `/` and `/pricing` returned HTTP 200.
- Clerk routes `/sign-in` and `/sign-up` returned HTTP 200 with Clerk/auth content present.
- Signed-out requests to `/create-trip`, `/my-trips`, and `/view-trip/sample-trip-123` returned HTTP 307 redirects to the sign-in route.

Open issues:
- Interactive sign-in, sign-out, and authenticated page access still require a browser session. The in-app browser automation tool was unavailable in this session, so this final human-in-the-browser check remains manual.
- Future Convex, route handlers, and server actions must repeat authorization at the server/data boundary; route protection alone is not authorization.
- npm repeated the allow-scripts review warning for `unrs-resolver`; no action was taken.

Next milestone:
- Milestone 07

## Milestone 07 - Convex + Clerk Auth Bridge

Changed:
- Installed the allowed `convex` dependency.
- Initialized an anonymous local Convex deployment with `npx convex dev --once`.
- Added a client-side `ConvexClientProvider` using `ConvexProviderWithClerk` and Clerk's `useAuth` hook.
- Wrapped the existing `ClerkProvider` children with the Convex provider in the root layout.
- Added `convex/auth.config.ts` using `process.env.CLERK_JWT_ISSUER_DOMAIN` and `applicationID: "convex"`.
- Added a temporary `convex/auth.ts` `whoAmI` query that reads `ctx.auth.getUserIdentity()` and returns only safe debug booleans.
- Added an authenticated `/create-trip` Convex identity check component.
- Added `NEXT_PUBLIC_CONVEX_SITE_URL` to environment docs as a generated Convex variable name.

Commands run:
- `git status --short --branch`
- `find app components lib -maxdepth 4 -type f | sort`
- `find . -maxdepth 3 -name 'convex' -o -name '_generated' -o -name '.env*'`
- `node -e "... checked Convex and Clerk variable-name presence without printing values ..."`
- `npm install convex`
- `npx convex dev --once`
- `npx convex env --help`
- `npx convex dev`
- `npx convex env --deployment local set CLERK_JWT_ISSUER_DOMAIN ...`
- `npx convex codegen --help`
- `npx convex codegen`
- `npx convex dev --once`
- `node -e "... checked Convex variable-name presence without printing values ..."`
- `npx convex env --deployment local list --names-only`
- `node -e "... derived Clerk issuer without printing it and ran npx convex dev --once with CLERK_JWT_ISSUER_DOMAIN in the child environment ..."`
- `node -e "... checked Convex and Clerk variable-name presence and format without printing values ..."`
- `npx convex dev --once`
- `rg "auth" convex/_generated/api.d.ts convex/_generated/api.js -n`
- `npx convex run auth:whoAmI`
- `npx convex run auth:whoAmI --identity '{"subject":"debug-subject","issuer":"https://debug.example","emailVerified":true}'`
- `rg "userId|currentUser|emailAddress|firstName|lastName|tokenIdentifier|identity\\.email|identity\\.name|identity\\.givenName|identity\\.familyName" app components convex -n`
- `npm run lint`
- `npm run build`
- `npm run start`
- `curl -sS -o /tmp/m07-home.html -w '/ %{http_code}\n' http://localhost:3000/`
- `curl -sS -o /tmp/m07-pricing.html -w '/pricing %{http_code}\n' http://localhost:3000/pricing`
- `curl -sS -o /tmp/m07-sign-in.html -w '/sign-in %{http_code}\n' http://localhost:3000/sign-in`
- `curl -sS -o /tmp/m07-sign-up.html -w '/sign-up %{http_code}\n' http://localhost:3000/sign-up`
- `curl -sS -o /tmp/m07-create-trip.html -D /tmp/m07-create-trip.headers -w '/create-trip %{http_code}\n' http://localhost:3000/create-trip`
- `curl -sS -o /tmp/m07-my-trips.html -D /tmp/m07-my-trips.headers -w '/my-trips %{http_code}\n' http://localhost:3000/my-trips`
- `curl -sS -o /tmp/m07-view-trip.html -D /tmp/m07-view-trip.headers -w '/view-trip/sample-trip-123 %{http_code}\n' http://localhost:3000/view-trip/sample-trip-123`
- `awk 'BEGIN{IGNORECASE=1} /^location:/{...}' /tmp/m07-create-trip.headers /tmp/m07-my-trips.headers /tmp/m07-view-trip.headers`
- `rg -q 'AI Trip Planner|Create Trip' /tmp/m07-home.html`
- `rg -q 'Pricing|Free access|Paid access' /tmp/m07-pricing.html`
- `rg -q 'Sign in|Sign up|clerk|Clerk' /tmp/m07-sign-in.html`
- `rg -q 'Sign up|Sign in|clerk|Clerk' /tmp/m07-sign-up.html`

Results:
- `npm install convex` completed, audited 614 packages, and reported 0 vulnerabilities.
- `npx convex dev --once` initialized a local anonymous Convex deployment and generated `convex/_generated/*`.
- Convex wrote generated Convex variable names to `.env.local`; values were not printed.
- `npx convex dev` prepared existing functions, then stopped after `convex/auth.config.ts` was added because `CLERK_JWT_ISSUER_DOMAIN` is not set in the Convex deployment environment.
- `npx convex codegen` also stopped on the same missing Convex environment variable, so generated API types do not yet include `api.auth.whoAmI`.
- Follow-up verification after manual setup still reports `CLERK_JWT_ISSUER_DOMAIN` missing from the Convex deployment environment.
- `.env.local` contains generated Convex variable names, but `CLERK_JWT_ISSUER_DOMAIN` was not present by name when checked.
- Passing `CLERK_JWT_ISSUER_DOMAIN` through the shell to `npx convex dev --once` did not satisfy Convex; it must be configured in the Convex deployment environment.
- Follow-up verification after configuring the cloud development deployment succeeded with `npx convex dev --once`.
- Generated Convex API types now include `api.auth.whoAmI`.
- `npx convex run auth:whoAmI` completed successfully for the unauthenticated/null contract.
- A synthetic Convex identity run returned only the safe debug booleans from `whoAmI`.
- Authored code does not return or render client-supplied user IDs, email addresses, names, photos, or Convex token identifiers.
- `npm run lint` passed.
- `npm run build` passed with Next.js 16.3.2 and `.env.local` loaded.
- Production route checks returned HTTP 200 for `/`, `/pricing`, `/sign-in`, and `/sign-up`.
- Signed-out production requests to `/create-trip`, `/my-trips`, and `/view-trip/sample-trip-123` returned HTTP 307 redirects to the sign-in route.

Open issues:
- Full browser-authenticated Convex token exchange still requires signing in through Clerk in a browser session. The server and Convex side are configured and synced; automated checks verified the unauthenticated contract and function behavior with a synthetic Convex identity.
- npm repeated allow-scripts review warnings for `unrs-resolver` and `esbuild`; no action was taken.

Next milestone:
- Milestone 08

## Milestone 08 - Database Schema and Authorization

Changed:
- Added Convex schema tables for `users` and `trips`.
- Added required indexes for user lookup by authenticated identity key and trip listing by owner/creation time.
- Added conservative validators for trip status, enrichment status, and a placeholder structured trip payload.
- Added `users:upsertCurrentUserFromIdentity`, deriving the stored user identity from `ctx.auth.getUserIdentity()`.
- Added secure trip functions to create, save, list, and get current-user trips.
- Returned sanitized trip records to clients without the internal `ownerIdentityKey`.
- Recorded the decision to use Convex document IDs as trip identifiers for now.

Commands run:
- `git status --short --branch`
- `sed -n ... AGENTS.md docs/*.md package.json`
- `rg "ownerIdentityKey|tokenIdentifier|identity\\.email|identity\\.name|identity\\.givenName|identity\\.familyName" app components -n`
- `rg "ownerId|ownerIdentityKey|user_id|userId|email" convex/trips.ts convex/users.ts -n`
- `npx convex dev --once`
- `npx convex run trips:listCurrentUserTrips`
- `npx convex run trips:createTrip '{"source":"Dhaka","destination":"Tokyo","durationDays":5,"budget":"moderate","groupSize":2}'`
- `npx convex run users:upsertCurrentUserFromIdentity`
- `npx convex run users:upsertCurrentUserFromIdentity --identity ...`
- `npx convex run trips:createTrip ... --identity ...`
- `npx convex run trips:getCurrentUserTrip ... --identity ...`
- `npx convex run trips:listCurrentUserTrips --identity ...`
- `rg "ownerIdentityKey" /tmp/m08-list-owner-a.json`
- `npx convex run trips:saveTrip ... --identity ...`
- `npm run lint`
- `npm run build`

Results:
- `npx convex dev --once` passed and synced the schema/functions.
- Unauthenticated `users` and `trips` functions rejected with `UNAUTHENTICATED`.
- Synthetic authenticated user upsert, trip create, trip get, trip list, and trip save checks passed.
- A different synthetic identity was rejected from reading another identity's trip with `UNAUTHORIZED`.
- Trip list output did not include the internal `ownerIdentityKey`.
- `npm run lint` passed.
- `npm run build` passed with Next.js 16.3.2.

Open issues:
- The trip payload validator is intentionally conservative and must be tightened when the AI itinerary and provider enrichment schemas are implemented.
- Synthetic debug user/trip records were created in the development Convex deployment during smoke testing.
- Full browser-authenticated Convex calls still depend on signing in through Clerk in a local browser session.

Next milestone:
- Milestone 09

## Milestone 09 - User Profile Sync

Changed:
- Added a silent `UserProfileSync` client component that runs inside the existing Convex/Clerk provider after Clerk has loaded and the user is signed in.
- Updated `users:upsertCurrentUserFromIdentity` to accept only optional display text while still deriving the identity key from `ctx.auth.getUserIdentity()`.
- Added `users:getCurrentUserProfile` for safe profile smoke checks.
- Removed the temporary visible Convex identity UI from `/create-trip`.
- Kept the small server-side `auth:whoAmI` query as a low-risk auth bridge test function.
- Recorded that Clerk remains the source of truth for authentication and billing, while Convex stores only minimal app profile data.

Commands run:
- `git status --short --branch`
- `sed -n ... AGENTS.md docs/*.md package.json`
- `rg --files app components convex docs`
- `sed -n ... app/layout.tsx components/convex-client-provider.tsx components/auth/convex-auth-status.tsx app/(app)/create-trip/page.tsx convex/*.ts`
- `npx convex dev --once`
- `npm run lint`
- `npm run build`
- `npx convex run users:upsertCurrentUserFromIdentity '{"displayName":"Milestone Nine A"}' --identity ...`
- `npx convex run users:upsertCurrentUserFromIdentity '{"displayName":"Milestone Nine B"}' --identity ...`
- `diff -u /tmp/m09-user-a-1 /tmp/m09-user-a-2`
- `cmp -s /tmp/m09-user-a-1 /tmp/m09-user-b`
- `npx convex run users:getCurrentUserProfile --identity ...`
- `npx convex run trips:createTrip ... --identity ...`
- `npx convex run trips:getCurrentUserTrip ... --identity ...`
- `npx convex run trips:listCurrentUserTrips --identity ...`
- `rg "$trip_id" /tmp/m09-list-b`
- `rg "ConvexAuthStatus|whoAmI|api\\.auth\\.whoAmI" app components convex -n -g '!convex/_generated/**'`
- `rg "ownerId|ownerIdentityKey|user_id|userId|emailAddress|primaryEmailAddress|imageUrl|token" app components convex -n -g '!convex/_generated/**'`

Results:
- `npx convex dev --once` passed and regenerated/synced Convex functions.
- `npm run lint` passed.
- `npm run build` passed with Next.js 16.3.2.
- Repeating the same synthetic authenticated profile upsert returned the same profile id.
- Two synthetic authenticated identities returned distinct Convex profile ids.
- Safe profile queries returned only `_id`, `displayName`, `createdAt`, and `updatedAt`.
- A trip created by one synthetic identity could not be read by the other; Convex returned `UNAUTHORIZED`.
- The other identity's trip list did not include the first identity's trip id.
- No client code passes owner ids, emails, image URLs, tokens, or Clerk metadata to Convex authorization.

Open issues:
- Full verification with two real Clerk test users still requires signing into the app in a browser with two Clerk accounts. Automated checks verified the same Convex authorization boundary with two synthetic authenticated identities.
- Synthetic debug profile/trip records were created in the development Convex deployment during smoke testing.

Next milestone:
- Milestone 10

## Milestone 10 - Create Trip UI Shell

Changed:
- Replaced the placeholder `/create-trip` authenticated page content with a client-driven local trip-planning shell.
- Added a two-column responsive layout with a conversation/selection panel and a live trip preview panel.
- Added typed local flow models for message role, UI selector, budget tier, group type, requirements, current step, loading state, and error state.
- Added deterministic mock assistant progression for source, destination, duration, budget, group, review, and complete states.
- Added UI-boundary validation for required text, duration range, group type, and group size.
- Added Reset/Start Over behavior.
- Kept all flow logic local; no AI, Convex persistence, Google Places, Mapbox, Arcjet, billing, fetch, or save calls were added.

Commands run:
- `git status --short --branch`
- `sed -n ... AGENTS.md docs/*.md package.json`
- `sed -n ... app/(app)/create-trip/page.tsx app/(app)/layout.tsx components/ui/*.tsx app/globals.css`
- `npm run lint`
- `npm run build`
- `rg "convex|api\\.|openai|openrouter|mapbox|google|fetch\\(|axios|saveTrip|createTrip\\(" app/(app)/create-trip components/create-trip -n`
- `node --experimental-strip-types --input-type=module ... create-trip-flow reducer smoke test`
- `npm run dev`
- `curl -sS -o /tmp/m10-create-trip.html -D /tmp/m10-create-trip.headers -w '/create-trip %{http_code}\\n' http://localhost:3000/create-trip`
- `curl -sS -o /tmp/m10-home.html -w '/ %{http_code}\\n' http://localhost:3000/`

Results:
- `npm run lint` passed.
- `npm run build` passed with Next.js 16.3.2.
- Source scan found no AI, Convex, Google, Mapbox, Arcjet, fetch, Axios, or save calls in the create-trip shell.
- Reducer smoke test validated missing-source error, bad-duration error, full local completion, message growth, destination state, and reset back to the source step.
- Local dev server started successfully on `http://localhost:3000`.
- Signed-out `/create-trip` returned HTTP 307, preserving Clerk route protection.
- Public `/` returned HTTP 200.

Open issues:
- Browser automation for desktop/mobile authenticated completion could not be run because the required browser JavaScript execution tool was not exposed in this session. The flow still needs a manual browser pass after signing in through Clerk.
- The Node reducer smoke test emitted a module-type warning because the project package is not marked as an ES module; no package metadata was changed.

Next milestone:
- Milestone 11

## Milestone 11 - Generative UI Component Mapping

Changed:
- Added a single `renderGenerativeUI` mapping from a narrow selector union to pre-built React components.
- Added focused typed UI blocks for source/destination input, duration input, budget selection, group size/type, review/confirm, and final placeholder states.
- Replaced the rough prompt-10 controls in `ConversationPanel` with the renderer output.
- Changed the create-trip reducer to accept typed submissions from components instead of rough field mutations.
- Added safe fallback rendering for unknown selector values.
- Kept canonical requirement state only in the reducer; assistant messages do not duplicate selector state.
- Added a persistent decision that AI/data may select pre-built components but must never generate JSX.

Commands run:
- `git status --short --branch`
- `sed -n ... AGENTS.md docs/*.md package.json`
- `sed -n ... components/create-trip/*.tsx components/create-trip/*.ts`
- `npm run lint`
- `npm run build`
- `node --experimental-strip-types --input-type=module ... create-trip-flow selector smoke test`
- `rg "convex|api\\.|openai|openrouter|mapbox|google|fetch\\(|axios|saveTrip|createTrip\\(" app/(app)/create-trip components/create-trip -n`
- `rg "renderGenerativeUI|UnknownSelectorFallback|aria-pressed|aria-label|onSubmit|onSelect" components/create-trip -n`
- `tool_search` for browser JavaScript execution tooling
- `npm run dev`
- `curl -sS -o /tmp/m11-create-trip.html -D /tmp/m11-create-trip.headers -w '/create-trip %{http_code}\\n' http://localhost:3000/create-trip`
- `curl -sS -o /tmp/m11-home.html -w '/ %{http_code}\\n' http://localhost:3000/`

Results:
- `npm run lint` passed.
- `npm run build` passed with Next.js 16.3.2.
- Selector smoke test walked `source > destination > duration > budget > group > review > final`, completed the flow, reset to `source`, and preserved validation for an empty source.
- Source scan found no AI, Convex persistence, Google, Mapbox, Arcjet, fetch, Axios, or save calls in the create-trip shell.
- Accessibility scan confirmed the mapped controls include labeled inputs, `aria-pressed` selection state, and typed submit/select callbacks.
- Local dev server started successfully on `http://localhost:3000`.
- Signed-out `/create-trip` returned HTTP 307, preserving Clerk route protection.
- Public `/` returned HTTP 200.

Open issues:
- Authenticated browser testing of every rendered selector still requires signing in through Clerk. Browser automation could not be used because the required JavaScript execution tool was not exposed in this session.
- The Node selector smoke test emitted the same module-type warning as the previous milestone because the project package is not marked as an ES module; no package metadata was changed.

Next milestone:
- Milestone 12

## Milestone 12 - AI Contract and Schema

Changed:
- Added shared AI contract types and strict JSON Schemas in `lib/ai/contract.ts`.
- Defined the conversational step response: assistant text, next UI selector, and optional normalized requirement update.
- Defined the final itinerary response: `travelPlan`, summary, hotels, and day-by-day itinerary activities.
- Added dependency-free pure parsers/guards that convert `unknown` data into typed data or explicit validation errors.
- Added valid and invalid fixtures in `lib/ai/fixtures.ts` for manual and future unit-test use.
- Reused shared budget, group, and UI selector types from the AI contract in the create-trip flow.
- Documented the AI boundary in `docs/ARCHITECTURE.md` and persistent contract decisions in `docs/DECISIONS.md`.

Commands run:
- `git status --short --branch`
- `sed -n ... AGENTS.md docs/*.md package.json`
- `rg --files app components convex lib docs`
- `sed -n ... convex/schema.ts components/create-trip/*.ts components/create-trip/*.tsx`
- `node --experimental-strip-types --input-type=module ... AI parser fixture smoke test`
- `rg "latitude|longitude|lat|lng|placeId|photo|canonical|additionalProperties|parseConversationalStepResponse|parseFinalItineraryResponse" lib/ai docs components/create-trip -n`
- `npm run lint`
- `npm run build`

Results:
- Valid conversational and final itinerary fixtures parsed successfully.
- Invalid conversational fixtures failed validation.
- Invalid final itinerary fixtures failed validation, including rejection of model-provided coordinate fields.
- Source scan confirmed strict schema markers, parser exports, and the documented canonical Google Places boundary.
- `npm run lint` passed.
- `npm run build` passed with Next.js 16.3.2.

Open issues:
- No OpenRouter network call is connected yet.
- Existing Convex `generatedTripPayload` validation remains the earlier conservative placeholder; it should be migrated carefully before saving real AI itinerary responses because development records may still use the placeholder shape.
- The Node parser smoke test emitted the same module-type warning as earlier milestones because the project package is not marked as an ES module; no package metadata was changed.

Next milestone:
- Milestone 13

## Milestone 13 - OpenRouter Server Client

Changed:
- Installed the `openai` package for OpenRouter's OpenAI-compatible API.
- Added a server-only OpenRouter client module in `lib/ai/openrouter.ts`.
- Added server-side validation for `OPEN_ROUTER_API_KEY` and `OPEN_ROUTER_MODEL` without printing values.
- Configured the OpenAI SDK with the OpenRouter base URL, app title header, no automatic retries, and a 20 second timeout.
- Added a temporary protected `/api/openrouter-smoke` route that requests strict JSON Schema structured output using the conversational contract from Milestone 12.
- Sanitized browser responses so raw provider errors, headers, request IDs, and key material are not exposed.
- Documented the OpenRouter server boundary and provider-error handling decisions.

Commands run:
- `git status --short --branch`
- `sed -n ... AGENTS.md docs/*.md package.json`
- `npm install openai`
- `node -p "require('./package.json').dependencies.openai"`
- `test -d node_modules/server-only`
- `rg "baseURL|defaultHeaders|timeout|signal|response_format" node_modules/openai -n --glob '*.d.ts'`
- `npm run build`
- `npm run lint`
- `node ... environment presence check for OPEN_ROUTER_API_KEY and OPEN_ROUTER_MODEL`
- `npm run dev`
- `curl -sS -o /tmp/m13-openrouter-smoke-anon.html -D /tmp/m13-openrouter-smoke-anon.headers -w '/api/openrouter-smoke %{http_code}\n' http://localhost:3000/api/openrouter-smoke`
- `curl -sS -o /tmp/m13-home.html -w '/ %{http_code}\n' http://localhost:3000/`
- `node --env-file=.env.local --experimental-strip-types --input-type=module ... OpenRouter structured-output smoke call`
- `curl -sS -o /tmp/m13-openrouter-smoke-anon-2.html -D /tmp/m13-openrouter-smoke-anon-2.headers -w '/api/openrouter-smoke %{http_code}\n' http://localhost:3000/api/openrouter-smoke`
- `curl -sS -o /tmp/m13-home-2.html -w '/ %{http_code}\n' http://localhost:3000/`

Results:
- `npm install openai` completed, audited 615 packages, and reported 0 vulnerabilities.
- `OPEN_ROUTER_API_KEY` is present by name.
- `OPEN_ROUTER_MODEL` is present by name.
- The live server-side OpenRouter smoke call succeeded with schema-valid JSON, assistant text present, `nextUISelector` set to `source`, provider model metadata present, and finish reason `stop`.
- Signed-out `/api/openrouter-smoke` returned HTTP 307 to `/sign-in`, verifying the route is not anonymously callable.
- Public `/` returned HTTP 200.
- `npm run lint` passed.
- `npm run build` passed with Next.js 16.3.2.
- The smoke request uses OpenRouter `provider.require_parameters: true` and a 600 token cap so structured-output routing has enough completion budget.
- Plain Node still cannot directly import `lib/ai/openrouter.ts` because its Next.js bundler-style extensionless import differs from Node's stripped TypeScript resolver, so the live command imported the shared contract directly and used the same SDK/base URL/request shape.

Open issues:
- If it has not already been rotated, the existing `OPEN_ROUTER_API_KEY` should be rotated in OpenRouter and replaced in `.env.local` because it was accidentally printed in terminal output during this milestone. Do not share or paste the old value anywhere.
- npm repeated allow-scripts review warnings for `unrs-resolver` and `esbuild`; no action was taken.

Next milestone:
- Milestone 14

## Milestone 14 - AI-Driven Conversation

Changed:
- Added `lib/ai/conversation.ts` with dependency-free request and response envelope validation for compact trip conversation payloads.
- Added authenticated `/api/ai-model` as the server boundary for AI trip-interviewer turns.
- Generalized `lib/ai/openrouter.ts` with `runOpenRouterConversationStep` while keeping the Milestone 13 smoke helper.
- Built a system instruction that collects only source, destination, duration, budget, and group details, returns the strict conversational schema, and does not generate final itineraries.
- Replaced deterministic mock progression in `/create-trip` with client calls to `/api/ai-model`.
- Preserved local UI boundary validation, disabled duplicate submissions while pending, and added abort/stale-response handling for reset.
- Added safe client fallback behavior for invalid or failed AI responses while preserving collected fields.
- Added deterministic `READY_FOR_FINAL` state after review confirmation; final itinerary generation remains disconnected.
- Updated create-trip copy and preview text to reflect the AI conversation boundary.
- Documented the AI conversation route and READY_FOR_FINAL decision.

Commands run:
- `git status --short --branch`
- `sed -n ... AGENTS.md docs/*.md package.json`
- `rg --files app components lib convex docs`
- `sed -n ... components/create-trip/*.tsx components/create-trip/*.ts lib/ai/*.ts app/api/*.ts`
- `npm run lint`
- `npm run build`
- `node ... environment presence check for OPEN_ROUTER_API_KEY and OPEN_ROUTER_MODEL`
- `rg "saveTrip|createTrip\\(|Google|Places|mapbox|billing|finalItinerary|parseFinalItinerary|hotels|itinerary" app/api/ai-model components/create-trip lib/ai/openrouter.ts -n`
- `rg "auth\\.protect|runOpenRouterConversationStep|parseTripConversationRequest|parseTripConversationResponseEnvelope|READY_FOR_FINAL|isLoading|AbortController" app/api/ai-model components/create-trip lib/ai -n`
- `npm run dev`
- `curl -sS -o /tmp/m14-ai-model-anon.html -D /tmp/m14-ai-model-anon.headers -w '/api/ai-model %{http_code}\n' -X POST http://localhost:3000/api/ai-model ...`
- `curl -sS -o /tmp/m14-create-trip.html -D /tmp/m14-create-trip.headers -w '/create-trip %{http_code}\n' http://localhost:3000/create-trip`
- `curl -sS -o /tmp/m14-home.html -w '/ %{http_code}\n' http://localhost:3000/`
- `node --env-file=.env.local --experimental-strip-types --input-type=module ... OpenRouter conversation smoke call`
- `node --experimental-strip-types --input-type=module ... create-trip reducer smoke test`

Results:
- `OPEN_ROUTER_API_KEY` is present by name.
- `OPEN_ROUTER_MODEL` is present by name.
- Signed-out `/api/ai-model` returned HTTP 307 to `/sign-in`, verifying the route is not anonymously callable.
- Signed-out `/create-trip` returned HTTP 307 to `/sign-in`, preserving route protection.
- Public `/` returned HTTP 200 and expected home content.
- A live server-side OpenRouter conversation smoke call succeeded with schema-valid JSON, assistant text present, `nextUISelector` set to `destination`, provider model metadata present, and finish reason `stop`.
- Reducer smoke testing passed for non-linear AI-selected steps, READY_FOR_FINAL transition, and reset.
- Source scans found no Arcjet integration, Convex trip saving, Google Places calls, Mapbox integration, billing checks, or final itinerary parsing/generation connected to the create-trip conversation.
- `npm run lint` passed.
- `npm run build` passed with Next.js 16.3.2.

Open issues:
- Full authenticated browser end-to-end testing through Clerk still requires signing into the local app with a Clerk test user. Automated checks covered route protection, live provider response shape, and reducer behavior.
- The Node reducer smoke test emitted the existing module-type warning because the project package is not marked as an ES module; no package metadata was changed.
- If it has not already been rotated, the existing `OPEN_ROUTER_API_KEY` should be rotated in OpenRouter and replaced in `.env.local` because it was accidentally printed in terminal output during Milestone 13.

Next milestone:
- Milestone 15

## Milestone 15 - Final Itinerary Generation

Changed:
- Added `lib/ai/itinerary.ts` with dependency-free validation for complete final-generation requests, response envelopes, and itinerary day-count matching.
- Extended the final itinerary contract with required `estimatedPriceText` fields and activity `timeWindow` fields.
- Added authenticated `/api/ai-itinerary` as a distinct final-generation route separate from conversational `/api/ai-model`.
- Added `runOpenRouterFinalItinerary` to the server-only OpenRouter module with strict final itinerary JSON Schema output.
- Added minimal/excluded reasoning controls and a larger token budget for final itinerary calls so structured JSON has enough output room.
- Added final-generation reducer actions separate from conversational actions.
- Added client-side final itinerary generation from `READY_FOR_FINAL`, with pending-state duplicate prevention, retry behavior, stale-response handling, and reset aborts.
- Stored generated itineraries only in client state.
- Rendered generated summaries, hotels, day-by-day activities, time windows, generated estimate text, and practical notes in the create-trip UI.
- Labeled presented prices as generated estimates and kept Google Places, Convex persistence, Arcjet, Mapbox, and billing disconnected.
- Updated architecture and decision docs for the final itinerary boundary and generated-estimate policy.

Commands run:
- `git status --short --branch`
- `sed -n ... AGENTS.md docs/*.md package.json`
- `rg --files app components lib docs`
- `sed -n ... lib/ai/*.ts components/create-trip/*.tsx components/create-trip/*.ts`
- `npm run lint`
- `npm run build`
- `npm run dev`
- `curl -sS -o /tmp/m15-ai-itinerary-anon.html -D /tmp/m15-ai-itinerary-anon.headers -w '/api/ai-itinerary %{http_code}\n' -X POST http://localhost:3000/api/ai-itinerary ...`
- `curl -sS -o /tmp/m15-home.html -w '/ %{http_code}\n' http://localhost:3000/`
- `node ... environment presence check for OPEN_ROUTER_API_KEY and OPEN_ROUTER_MODEL`
- `node --env-file=.env.local --experimental-strip-types --input-type=module ... three OpenRouter final itinerary smoke calls`
- `node --env-file=.env.local --experimental-strip-types --input-type=module ... Bali final itinerary retry with minimal reasoning`
- `node ... inline itinerary day-count mismatch validation smoke check`
- `rg "convex|saveTrip|createTrip\\(|GOOGLE|Google Places|mapbox|Mapbox|billing|CLERK_SECRET|OPEN_ROUTER_API_KEY" app/api/ai-itinerary components/create-trip lib/ai -n`

Results:
- `OPEN_ROUTER_API_KEY` is present by name.
- `OPEN_ROUTER_MODEL` is present by name.
- Signed-out `/api/ai-itinerary` returned HTTP 307 to `/sign-in`, verifying the route is not anonymously callable.
- Public `/` returned HTTP 200.
- Live final-generation smoke tests passed for Tokyo 3 days, Paris 2 days, and Bali 1 day.
- Each passing live final-generation response parsed through the strict final itinerary schema and had itinerary day count matching requested duration.
- The first Bali 1-day attempt hit provider `finishReason: length`; increasing final token budget and sending minimal/excluded reasoning produced a passing retry.
- Inline day-count mismatch validation returned the clear error `generated itinerary day count did not match the requested duration`.
- Source scan found no Convex persistence, Google Places integration, Mapbox integration, Arcjet integration, or billing enforcement in the final-generation path.
- `npm run lint` passed.
- `npm run build` passed with Next.js 16.3.2.

Open issues:
- Full authenticated browser E2E through Clerk still requires signing into the local app with a Clerk test user.
- Generated hotels, prices, addresses, and place names are unverified model output until revised Geoapify enrichment is implemented.
- Final itinerary results are client-state only and are not persisted to Convex yet.
- The Node live-smoke commands emitted the existing module-type warning because the project package is not marked as an ES module; no package metadata was changed.
- If it has not already been rotated, the existing `OPEN_ROUTER_API_KEY` should be rotated in OpenRouter and replaced in `.env.local` because it was accidentally printed in terminal output during Milestone 13.

Next milestone:
- Milestone 16

## Milestone 16 - Save Trip

Changed:
- Tightened new Convex trip saves to the validated final itinerary schema from Milestones 12 and 15.
- Added a server-authorized `trips:saveGeneratedTrip` mutation that derives ownership from `ctx.auth.getUserIdentity()`.
- Used Convex document IDs as the saved trip identifiers; no UUID dependency was added.
- Added a `saveRequestKey` index and mutation lookup for idempotent save retries.
- Added `groupType` and final itinerary payload support to saved trip records.
- Kept explicit legacy read compatibility for earlier development trip records with old placeholder payloads and old budget labels; new save mutations only accept current budget tiers and final itinerary payloads.
- Added client save state, Save Trip/Retry Save controls, duplicate-submit prevention, and redirect to `/view-trip/[tripId]` after a successful save.
- Updated `/view-trip/[tripId]` to load saved trip data through an owner-authorized Convex query.
- Kept Google Places enrichment, Mapbox, Arcjet quota, and billing disconnected.

Commands run:
- `git status --short --branch`
- `sed -n ... AGENTS.md docs/*.md package.json`
- `sed -n ... convex/schema.ts convex/trips.ts components/create-trip/*.ts* app/(app)/view-trip/[tripId]/page.tsx`
- `npx convex dev --once`
- `npx convex data trips --format json | node ... minimal legacy-shape inspection`
- `node --input-type=module ... Convex save idempotency and owner/other-user authorization smoke test`
- `node --input-type=module ... unauthenticated save rejection and public-id query smoke test`
- `npm run lint`
- `npm run build`
- `npx convex codegen`

Results:
- Initial `npx convex dev --once` failed because existing development `trips` documents used legacy budget values from older milestones.
- After adding explicit legacy read compatibility, `npx convex dev --once` passed and Convex functions were ready.
- Convex smoke test saved a generated itinerary for a synthetic authenticated identity.
- Repeating the same save with the same `saveRequestKey` returned the same trip ID.
- The owner identity could fetch the saved trip, and a different identity was rejected with `UNAUTHORIZED`.
- An unauthenticated save was rejected with `UNAUTHENTICATED`.
- The string-based `/view-trip/[tripId]` Convex query succeeded for the owner.
- `npm run lint` passed.
- `npm run build` passed with Next.js 16.3.2.
- `npx convex codegen` passed.

Open issues:
- Full browser E2E through Clerk still requires signing into the local app with a Clerk test user, then running create -> generate -> save -> redirect.
- Existing development Convex data includes legacy test trips from earlier milestones. The schema keeps them readable, but new trip saves use the current final itinerary contract.
- Generated hotels, prices, addresses, and place names remain unverified model output until revised Geoapify enrichment is implemented.
- If it has not already been rotated, the existing `OPEN_ROUTER_API_KEY` should be rotated in OpenRouter and replaced in `.env.local` because it was accidentally printed in terminal output during Milestone 13.

Next milestone:
- Milestone 17

## Milestone 17 - View Trip Data Page

Changed:
- Refined the secure Convex trip view query to return explicit view states for unauthenticated, malformed ID, not found, unauthorized, malformed legacy data, and valid trip data.
- Kept Convex identity and ownership checks as the authoritative data boundary.
- Kept the Next.js dynamic route on the current async App Router `params` API.
- Reworked the saved trip page into a minimal data view with direct props instead of a TripDetailContext.
- Rendered a compact trip header with destination, source, duration, budget, group size, created date, and trip ID.
- Reduced itinerary presentation to summary/count data only; no Google Places, Mapbox, Arcjet, billing, or external network calls were added.

Commands run:
- `git status --short --branch`
- `sed -n ... AGENTS.md docs/*.md package.json`
- `sed -n ... convex/trips.ts convex/schema.ts app/(app)/view-trip/[tripId]/page.tsx components/trips/saved-trip-detail.tsx`
- `npx convex dev --once`
- `node --input-type=module ... Convex view-state smoke test`
- `npx convex run --inline-query ... valid-missing-ID candidate search`
- `npm run lint`
- `npm run build`
- `npx convex codegen`
- `rg -nP '[^\\x00-\\x7F]' app components convex lib docs`
- `rg "Google Places|GOOGLE_PLACE|mapbox|Mapbox|billing|OPEN_ROUTER_API_KEY|OPEN_ROUTER_MODEL|fetch\\(" ...`

Results:
- `npx convex dev --once` passed and Convex functions were ready.
- Valid owned trip query returned `ok`.
- Malformed route ID query returned `malformed_id`.
- Another synthetic user's trip query returned `unauthorized`.
- Unauthenticated query returned `unauthenticated`.
- Legacy/draft trip query returned `malformed_legacy_data`.
- A bounded search did not find a syntactically valid missing Convex trip ID in the current development deployment, so the implemented `not_found` branch was not exercised without adding destructive or test-only code.
- `npm run lint` passed.
- `npm run build` passed with Next.js 16.3.2.
- `npx convex codegen` passed.
- Source scans found no Google Places, Mapbox, Arcjet, billing, OpenRouter secret access, fetch calls, or non-ASCII edits in the touched path.

Open issues:
- Full browser E2E through Clerk still requires signing into the local app with a Clerk test user to view an actual saved trip page.
- The `not_found` state is implemented for valid Convex IDs that no longer exist, but it was not automatically reproduced because this milestone did not add deletion/debug code.
- Existing development Convex data still includes legacy test trips from earlier milestones; those now render a distinct legacy-data state.
- If it has not already been rotated, the existing `OPEN_ROUTER_API_KEY` should be rotated in OpenRouter and replaced in `.env.local` because it was accidentally printed in terminal output during Milestone 13.

Next milestone:
- Milestone 18

## Milestone 18 - Trip Presentation Components

Changed:
- Added a pure trip presentation adapter in `lib/trips/presentation.ts` that validates stored model payloads and normalizes display data.
- Added focused trip presentation components for the summary/header, hotel list/cards, day-by-day timeline, and activity/place cards.
- Rendered stored itinerary content defensively with optional field handling and fallback messages.
- Labeled unverified prices and place details as AI-generated estimates.
- Added local photo placeholders for hotels and activities without calling Google Places.
- Reworked the saved trip view container to handle Convex view states and pass valid trip data directly to presentation components.
- Kept Google Places, Mapbox, payments, Arcjet, external fetches, and new dependencies out of this milestone.

Commands run:
- `git status --short --branch`
- `sed -n ... AGENTS.md docs/*.md package.json`
- `sed -n ... components/trips/saved-trip-detail.tsx lib/ai/contract.ts app/(app)/view-trip/[tripId]/page.tsx convex/trips.ts`
- `node ... in-memory TypeScript smoke test for buildTripPresentation`
- `npm run lint`
- `npm run build`
- `rg -nP '[^\\x00-\\x7F]' app components convex lib docs`
- `rg "Google Places|GOOGLE_PLACE|mapbox|Mapbox|billing|OPEN_ROUTER_API_KEY|OPEN_ROUTER_MODEL|fetch\\(|axios|Aceternity|Magic UI" ...`

Results:
- Pure presentation smoke test passed for a 1-day trip, a 7-day trip, long place names, missing optional hotel/place fields, and malformed missing payload rejection.
- `npm run lint` passed.
- `npm run build` passed with Next.js 16.3.2.
- Source scans found no Google Places, Mapbox, Arcjet, billing, OpenRouter secret access, fetch/Axios usage, Aceternity/Magic UI dependency, or non-ASCII edits in the touched path.

Open issues:
- Full browser E2E through Clerk still requires signing into the local app with a Clerk test user and opening a saved trip.
- Place photos are placeholders until revised Geoapify enrichment is implemented.
- If it has not already been rotated, the existing `OPEN_ROUTER_API_KEY` should be rotated in OpenRouter and replaced in `.env.local` because it was accidentally printed in terminal output during Milestone 13.

Next milestone:
- Milestone 19

## Milestone 19 - My Trips

Changed:
- Replaced the `/my-trips` placeholder with a signed-in saved-trip dashboard.
- Added `components/trips/my-trips-dashboard.tsx` using the owner-scoped `trips:listCurrentUserTrips` Convex query.
- Added responsive saved-trip cards with destination, source, duration, budget/group label, created date, status, enrichment state, placeholder imagery, and links to `/view-trip/[tripId]`.
- Added a loading skeleton, empty state with Create Trip CTA, and route-level error state.
- Added a pure `lib/trips/dashboard.ts` adapter for defensive card formatting.
- Kept sorting newest first through the existing `by_owner_created_at` index and `order("desc")` query.
- Did not add delete/archive, Google Places, Mapbox, billing, Arcjet, external fetches, or dependencies.

Commands run:
- `git status --short --branch`
- `sed -n ... AGENTS.md docs/*.md package.json`
- `sed -n ... app/(app)/my-trips/page.tsx components/trips/*.tsx lib/trips/*.ts convex/trips.ts`
- `npm run lint`
- `npm run build`
- `node --input-type=module ... Convex list dashboard smoke test`
- `rg -nP '[^\\x00-\\x7F]' app components convex lib docs`
- `rg "owner|email|userId|user_id|Google Places|GOOGLE_PLACE|mapbox|Mapbox|billing|OPEN_ROUTER_API_KEY|OPEN_ROUTER_MODEL|fetch\\(|axios|delete|archive" ...`
- `curl -sS -o /tmp/m19-my-trips.html -D /tmp/m19-my-trips.headers -w '/my-trips %{http_code}\\n' http://localhost:3000/my-trips`

Results:
- Convex smoke test passed for a synthetic user with zero trips.
- Convex smoke test passed for a synthetic user with one saved trip.
- Convex smoke test passed for a synthetic user with several saved trips.
- Newest-first ordering was verified for newly created synthetic fixtures.
- A second synthetic user could not see another user's trips.
- Signed-out `/my-trips` returned HTTP 307 to the sign-in flow.
- `npm run lint` passed.
- `npm run build` passed with Next.js 16.3.2.
- Source scans found no route/query owner, email, or user ID parameter handling in the dashboard path, and no Google Places, Mapbox, Arcjet, billing, fetch/Axios, delete/archive, or non-ASCII edits.

Open issues:
- Full authenticated browser E2E through Clerk still requires signing into the local app with a Clerk test user and opening `/my-trips`.
- Trip card images remain placeholders until revised Geoapify enrichment is implemented.
- If it has not already been rotated, the existing `OPEN_ROUTER_API_KEY` should be rotated in OpenRouter and replaced in `.env.local` because it was accidentally printed in terminal output during Milestone 13.

Next milestone:
- Milestone 19A

## Milestone 19A - Place Provider Migration: Google Places to Geoapify

Changed:
- Updated current source-of-truth docs so Geoapify is the selected place-enrichment provider instead of Google Places API (New).
- Recorded the architecture deviation explicitly: original provider was Google Places API (New), replacement provider is Geoapify, and the reason is the unavailable Google Cloud billing/payment prerequisite.
- Documented that Geoapify calls are server-only through a future internal `app/api/place-enrichment/route.ts` boundary.
- Documented `GEOAPIFY_API_KEY` as server-only and explicitly prohibited `NEXT_PUBLIC_GEOAPIFY_API_KEY`.
- Documented the future provider-neutral enriched place contract: provider, providerPlaceId, displayName, formattedAddress, location, optional image, and attribution metadata.
- Updated active AI validation and prompt wording to say provider enrichment, not Google, supplies canonical place data.
- Preserved historical notes about earlier prompts; Google-specific historical mentions are superseded by this migration.
- Did not add a Geoapify runtime route, API call, dependency, or UI behavior change.

Commands run:
- `git status --short --branch && git branch --show-current`
- `sed -n ... AGENTS.md docs/*.md package.json`
- `rg -n -i "Google Places|Places API \\(New\\)|GOOGLE_PLACE_API_KEY|NEXT_PUBLIC_GOOGLE_PLACE_API_KEY|canonical Google|Google place|Google photo|photo resource names|canonical coordinates|canonical location|placeId|coordinates|photos|photo" ...`
- `rg -n "GOOGLE_PLACE_API_KEY|NEXT_PUBLIC_GOOGLE_PLACE_API_KEY|NEXT_PUBLIC_GEOAPIFY_API_KEY|GEOAPIFY_API_KEY|Google Places|Geoapify|placeId|providerPlaceId|canonical" ...`
- `node -e "... checked place-provider environment variable names without printing values ..."`
- `npm run lint`
- `npm run build`

Results:
- Current architecture, spec, decisions, and environment docs identify Geoapify as the future place-enrichment provider.
- `GEOAPIFY_API_KEY` is documented server-only.
- `NEXT_PUBLIC_GEOAPIFY_API_KEY` is documented only as prohibited.
- `.env.local` contains `GEOAPIFY_API_KEY` by name, and no public Geoapify or Google place-provider key names were present.
- No Geoapify network call was implemented.
- No new dependency was installed.
- AI-generated coordinates remain non-authoritative.
- `npm run lint` passed.
- `npm run build` passed with Next.js 16.3.2.

Open issues:
- Revised Prompt 20 must implement Geoapify enrichment and respect Geoapify free-plan plus OpenStreetMap attribution requirements.
- Configure `GEOAPIFY_API_KEY` in deployment environments when Revised Prompt 20 is implemented; no value was printed in this milestone.

Next milestone:
- Revised Prompt 20

## Revised Prompt 20 - Geoapify Server Place Adapter

Changed:
- Added the authenticated provider-neutral `app/api/place-enrichment/route.ts` server route.
- Added `lib/places/place-enrichment.ts` with the internal `PlaceEnrichment` type, request validation, request length limits, search-text construction, and attribution metadata.
- Added `lib/places/geoapify.ts` as a server-only Geoapify adapter using built-in `fetch`.
- Implemented Geoapify Geocoding Search lookup with a small result limit and normalized `providerPlaceId`, display name, formatted address, and canonical coordinates.
- Implemented optional Geoapify Place Details lookup for `wiki_and_media.image`; details failures fall back to the base geocoding result.
- Added sanitized handling for missing configuration, no results, provider auth failures, rate/quota responses, malformed provider data, provider 5xx failures, and timeouts.
- Kept Geoapify URLs and the `GEOAPIFY_API_KEY` server-only; route JSON responses and development diagnostics do not include the key or full provider request URLs.
- Updated architecture and decision docs for the implemented route, server-only adapter, canonical provider coordinates, AI-coordinate hint policy, and attribution requirements.
- Did not modify stored trip data, add UI, add dependencies, or implement maps.

Commands run:
- `git status --short --branch && git branch --show-current`
- `sed -n ... AGENTS.md docs/*.md package.json`
- `rg --files app lib components convex docs | sort`
- Official Geoapify documentation lookup for Geocoding Search, Place Details, and attribution requirements
- `npm run lint`
- `node --env-file=.env.local --experimental-strip-types --input-type=module -e "... attempted direct adapter smoke import ..."`
- `node --env-file=.env.local -e "... live Geoapify lookup with sanitized output ..."`
- `npm run dev`
- `curl -sS ... -X POST http://localhost:3000/api/place-enrichment ...`
- `npm run build`
- `rg -n "NEXT_PUBLIC_GEOAPIFY_API_KEY|GEOAPIFY_API_KEY|geoapify.com/v|apiKey|console\\.(log|warn|error)|axios|Google Places|GOOGLE_PLACE" app lib docs package.json`
- `node --experimental-strip-types --input-type=module -e "... place request parser smoke check ..."`
- `git diff --stat`

Results:
- `npm run lint` passed.
- Live Geoapify lookup for a public place returned a valid normalized shape with provider, providerPlaceId presence, display name, formatted address presence, finite coordinates, attribution provider, and optional image availability. No key or provider URL was printed.
- Signed-out POST to `/api/place-enrichment` returned HTTP 307 to `/sign-in`, verifying the route is protected.
- `npm run build` passed with Next.js 16.3.2 and included `/api/place-enrichment`.
- Parser smoke check accepted a trimmed valid request and rejected an overlong query plus a non-object body. Node emitted the existing module-type warning; no package metadata was changed.
- Direct adapter import through plain Node did not run because Node cannot resolve the app's Next.js `@/` path alias outside the Next build. The Next production build compiled the adapter successfully, and the live provider lookup was verified with the same documented endpoint/field contract.
- Source scan found no Axios dependency/use and no `NEXT_PUBLIC_GEOAPIFY_API_KEY` outside documentation that explicitly prohibits it.

Open issues:
- Full authenticated browser/API smoke through Clerk still requires signing in locally with a Clerk test user.
- Place enrichment is not persisted to Convex yet and stored trip data remains unchanged.
- Superseded by Milestone 24A: future map rendering uses Leaflet with
  OpenStreetMap-compatible tiles instead of Mapbox.

Next milestone:
- Milestone 21

## Milestone 21 - Place Enrichment in the UI

Changed:
- Added a client-side place enrichment layer in `components/trips/place-enrichment.tsx`.
- Hotel and activity cards now call only the internal `/api/place-enrichment` route and consume only the normalized `PlaceEnrichment` contract.
- Added a modest module-level in-memory lookup cache keyed by normalized semantic query, destination, city, and address context.
- Rendered canonical formatted address, providerPlaceId, and Geoapify coordinates for enriched hotels and activities.
- Added optional provider image rendering with HTTPS-only URL validation and stable image placeholders.
- Added stable loading, empty, and error states so one failed lookup does not break the itinerary.
- Added reusable Geoapify and OpenStreetMap attribution to the trip presentation.
- Extended shared response validation in `lib/places/place-enrichment.ts` so the client validates route responses before rendering.
- Documented that enrichment remains UI/in-memory only for now; no Convex schema or stored trip data was changed.
- Did not add Mapbox, dependencies, billing, Arcjet, or persistent caching.

Commands run:
- `git status --short --branch && git branch --show-current`
- `sed -n ... AGENTS.md docs/*.md package.json`
- `sed -n ... components/trips/trip-presentation.tsx components/trips/saved-trip-detail.tsx lib/trips/presentation.ts app/api/place-enrichment/route.ts lib/places/place-enrichment.ts`
- `npm run lint`
- `node --experimental-strip-types --input-type=module -e "... normalized response/request parser smoke check ..."`
- `node --env-file=.env.local -e "... live Geoapify exact, ambiguous-with-context, and no-result lookups with sanitized output ..."`
- `node -e "... provider auth/error smoke with deliberately fake key ..."`
- `node --env-file=.env.local -e "... missing-image and Place Details failure smoke checks ..."`
- `npm run build`
- `rg -n "NEXT_PUBLIC_GEOAPIFY_API_KEY|GEOAPIFY_API_KEY|geoapify\\.com/v|apiKey|axios|mapbox|Mapbox|raw Geoapify|fetch\\(" app components lib docs package.json`
- `rg -n "providerPlaceId|formattedAddress|Canonical coordinates|PlaceAttributionNotice|usePlaceEnrichment|placeLookupCache|https:" components/trips lib/places app/api/place-enrichment docs/ARCHITECTURE.md docs/DECISIONS.md`
- `git diff --stat`

Results:
- `npm run lint` passed after adjusting the enrichment hook to avoid synchronous state writes inside effects.
- `npm run build` passed with Next.js 16.3.2.
- Shared parser smoke accepted a valid normalized place response, accepted a no-result error envelope, rejected malformed coordinates, and confirmed repeated semantic context normalizes consistently.
- Live exact lookup returned a provider place ID, formatted address, and finite coordinates.
- Live ambiguous lookup with destination context returned a provider place ID, formatted address, and finite coordinates.
- Live gibberish lookup returned zero results for the provider no-result case.
- Provider auth/error smoke returned a non-success provider status with a deliberately fake key value; no real key or URL was printed.
- Missing-image smoke found a geocoded place with no details image and verified the fallback condition.
- Place Details failure smoke returned a non-success details status, matching the adapter's non-fatal fallback path.
- Source scans found no public Geoapify key, no Axios, no Mapbox implementation, and UI fetches only to internal app routes.

Open issues:
- Full authenticated browser verification still requires signing in with a Clerk test user and opening a saved trip containing hotels and activities.
- Enriched canonical place data remains in-memory UI state only; persist it later only if map behavior requires it.
- The rate-limit UI path uses the same normalized error rendering as other provider errors; a live 429 was not intentionally triggered.

Next milestone:
- Milestone 22

## Milestone 23 - Clerk Billing UI

Changed:
- Replaced the `/pricing` placeholder with Clerk's current `PricingTable` component from `@clerk/nextjs`.
- Configured the pricing table for user/B2C plans and set successful checkout continuation to `/create-trip`.
- Kept `/pricing` public so signed-out users can review plans before signing in.
- Kept the existing free-quota CTA path from create-trip quota errors to `/pricing`.
- Left `UserButton` as the account-management entry point; Clerk-managed billing management appears there when user billing plans are enabled and public in Clerk.
- Documented that Clerk Billing owns checkout/subscription state and that Convex must not duplicate subscription status as security truth.
- Did not hardcode a paid plan, feature, or entitlement slug.
- Did not implement paid Arcjet bypass or AI authorization changes.
- Did not add dependencies or integrate Stripe directly.

Commands run:
- `git status --short --branch && git branch --show-current`
- `sed -n ... AGENTS.md docs/*.md package.json`
- `rg -n "PricingTable|UserButton|billing|Billing|plan|subscription|commerce|organizationProfile|userProfile" node_modules/@clerk/nextjs ...`
- Official Clerk Billing documentation lookup for B2C plans, `PricingTable`, `UserButton`, and subscription management
- `npm run lint`
- `npm run build`
- `npm run start -- --port 3001`
- `curl -sS -o /tmp/m23-pricing.html -D /tmp/m23-pricing.headers -w '%{http_code}\\n' http://localhost:3001/pricing`
- `node --env-file=.env.local -e "... checked Clerk variable-name presence without printing secret values ..."`

Results:
- `npm run lint` passed.
- `npm run build` passed with Next.js 16.3.2 and included `/pricing`.
- Production `/pricing` returned HTTP 200 and rendered the page shell with Clerk Billing copy and the Clerk `PricingTable` client component boundary.
- Required Clerk variable names are present by name-presence check.
- No plan, feature, entitlement slug, checkout status, or subscription state was duplicated into Convex.

Open issues:
- Clerk Dashboard setup still needs to be completed or confirmed:
  1. Enable Billing in the Clerk Dashboard for this development instance.
  2. Use Clerk's development payment gateway for local/test checkout.
  3. Create a user/B2C paid subscription plan.
  4. Mark the plan publicly available so it appears in `PricingTable`.
  5. Add a feature/entitlement for unlimited trip generation and record the exact slug before Milestone 24.
  6. Verify `/pricing` visually while signed out and signed in.
  7. Complete a test checkout and confirm Clerk account management exposes subscription management.
- Paid users still do not bypass Arcjet. That belongs to Milestone 24 after the exact entitlement slug is confirmed.

Next milestone:
- Milestone 24 after Clerk Dashboard setup and checkout verification

## Milestone 24 - Clerk Billing Paid Access

Changed:
- Added `lib/billing/trip-generation-access.ts` with the confirmed Clerk Billing feature key `unlimited_trip_generation`.
- Updated `/api/ai-itinerary` to authenticate with Clerk, check `authObject.has({ feature })` server-side, and bypass the free Arcjet token-bucket quota only for premium users.
- Kept final-generation request validation and OpenRouter response validation for both free and premium users.
- Returned a small typed access status (`free` or `premium`, plus whether quota was enforced) in final-generation responses.
- Updated the create-trip reducer and final-generation UI to show a Free/Premium status badge from the server response.
- Preserved the quota-block Pricing CTA for free users.
- Corrected create-trip preview copy so it no longer says quota and billing are disconnected.
- Documented that Clerk remains the billing authority and Convex does not store premium status as security truth.
- Did not accept client-supplied `isPremium`, plan names, subscription flags, or entitlement claims.
- Did not add dependencies, Stripe integration, Mapbox, or new persistence.
- Corrected the entitlement value after Clerk dashboard setup confirmation: current Clerk B2C Billing docs check features with the configured dashboard slug directly, and the installed SDK type accepts the exact slug even though autocomplete suggests scoped examples.

Commands run:
- `git status --short --branch && git branch --show-current`
- `sed -n ... AGENTS.md docs/*.md package.json`
- `node --env-file=.env.local -e "... checked required variable-name presence without printing values ..."`
- `node -e "... listed matching .env.local variable names only ..."`
- `rg -n "unlimited_trip_generation|ENTITLE|FEATURE|PLAN|PREMIUM|Billing|billing|has\\(" app components lib docs convex package.json -g '!*.js'`
- Official Clerk authorization and B2C Billing documentation lookup
- Inspected installed `@clerk/shared` types for `CheckAuthorizationParams`, `FeatureProtectParams`, and `Autocomplete`
- `rg -n "user:unlimited_trip_generation|unlimited_trip_generation" app components lib docs package.json`
- `npm run lint`
- `npm run build`
- Direct Arcjet token-bucket smoke with a synthetic user ID
- `npm run start -- --port 3001`
- `curl -sS ... -X POST http://localhost:3001/api/ai-itinerary ...`

Results:
- Clerk and OpenRouter variable names are present by name-presence check. Values were not printed.
- `npm run lint` passed.
- `npm run build` passed with Next.js 16.3.2 and included `/api/ai-itinerary`.
- Signed-out POST to `/api/ai-itinerary` returned HTTP 307 to the sign-in flow, verifying unauthenticated calls are still rejected before quota or AI work.
- Direct Arcjet smoke used a synthetic user ID and returned safe decision metadata only. It verified Arcjet key connectivity and rate-limit decisions, but local direct calls returned `ALLOW` twice, so browser-authenticated quota exhaustion should still be verified in-app.
- The premium bypass path is implemented through Clerk's server-verified `has({ feature: "unlimited_trip_generation" })` check. No client flag can authorize premium access.
- After the dashboard confirmation correction, no active `user:unlimited_trip_generation` references remain. The production build passed, which verifies the installed Clerk type surface accepts the exact dashboard slug.

Open issues:
- Full premium-user verification requires signing in with a Clerk test user that has the `unlimited_trip_generation` feature through Clerk Billing, then generating an itinerary and confirming the Premium badge plus quota bypass.
- Full free exhausted verification should be done in the browser with a signed-in free Clerk user because the standalone Arcjet script does not reliably simulate the full Next.js request context.
- No separate Arcjet bot/security rules are configured yet; if added later, they should run for both free and premium users.

Next milestone:
- Milestone 24A

## Milestone 24A - Map Provider Migration: Mapbox to Leaflet + OpenStreetMap

Changed:
- Updated current source-of-truth docs so future map work uses Leaflet with an OpenStreetMap-compatible tile layer instead of Mapbox GL JS.
- Recorded the architecture deviation explicitly: original provider was Mapbox, replacement approach is Leaflet plus OpenStreetMap-compatible tiles, and the reason is unavailable Mapbox payment-method onboarding.
- Removed `NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN` as a current environment requirement.
- Documented that no Leaflet or OpenStreetMap secret is required for the selected setup.
- Documented the provider-neutral future map contract: normalized Geoapify coordinates feed a Leaflet client map with OSM-compatible tiles, markers, and popups.
- Documented that Geoapify remains server-side and authoritative for canonical map coordinates and provider place IDs.
- Documented that OpenStreetMap attribution and tile usage obligations must be respected, and that public OSM tiles are not an unlimited production CDN or SLA-backed service.
- Updated active create-trip preview copy to refer to the future Leaflet map milestone.
- Marked the older Mapbox future-work note as superseded by this migration.
- Preserved working behavior through Milestone 24. No map dependency, map component, runtime refactor, or Prompt 25 work was added.

Commands run:
- `git status --short --branch`
- `sed -n ... AGENTS.md docs/*.md package.json`
- `rg -n -i "mapbox|mapbox-gl|NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN|Mapbox token|Mapbox globe|WebGL|3D route|3D map|public Mapbox|canonical Mapbox|globe" . -g '!node_modules' -g '!.next' -g '!.git'`
- `rg -n -i "map|coordinates|providerPlaceId|location|Geoapify|OpenStreetMap|tile|attribution" app components lib convex docs -g '!node_modules' -g '!.next'`
- `rg -n -i "leaflet|OpenStreetMap|OSM|tile|NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN|Mapbox" docs/PROJECT_SPEC.md docs/ARCHITECTURE.md docs/DECISIONS.md docs/ENVIRONMENT.md components/create-trip/trip-preview-panel.tsx`
- `node -e "... checked leaflet/react-leaflet/mapbox-gl dependency absence ..."`
- Official OpenStreetMap tile usage policy lookup
- `npm run lint`
- `npm run build`

Results:
- Current product, architecture, decision, and environment docs identify Leaflet plus OpenStreetMap-compatible tiles as the future map approach.
- `NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN` is no longer documented as a required current environment variable.
- No `leaflet`, `react-leaflet`, `mapbox-gl`, or map implementation dependency was installed.
- Active code has no Mapbox integration; only historical progress notes mention Mapbox as earlier non-implementation history or as superseded by this migration.
- `npm run lint` passed.
- `npm run build` passed with Next.js 16.3.2.

Open issues:
- Future map implementation must choose a tile URL in application code/configuration, include visible attribution, and respect the selected tile provider policy.
- If production traffic exceeds appropriate use of public OSM standard tiles, switch to a suitable OSM-derived tile provider or self-hosted tiles before launch.

Next milestone:
- Milestone 25

## Milestone 25 - Leaflet Interactive Map

Changed:
- Verified Leaflet's current stable package before installation. Leaflet 1.9.4 is the stable/latest release; Leaflet 2.0.0-alpha.1 remains alpha and was not used.
- Installed `leaflet@1.9.4`.
- Added `@types/leaflet` only after confirming the installed Leaflet package does not ship TypeScript declaration files.
- Imported Leaflet CSS from `app/layout.tsx`, which is the existing Next.js global CSS boundary.
- Added `components/trips/trip-map.tsx` as a dedicated client component that dynamically imports Leaflet inside `useEffect`.
- Initialized `L.map` with a ref container, guarded against double initialization, invalidated size after render, and called `map.remove()` on cleanup.
- Added the application-controlled standard HTTPS OpenStreetMap tile URL with visible OpenStreetMap attribution.
- Centered the map on one canonical Geoapify-enriched place when available. If enrichment is unavailable, the map uses a documented global fallback center.
- Added the map to saved-trip presentation without itinerary markers, popups, clustering, extra plugins, map tokens, or map environment variables.
- Reused the existing normalized place-enrichment contract and did not depend on raw Geoapify JSON or AI coordinates.
- Documented the implemented Leaflet boundary and OSM tile policy constraints.

Commands run:
- `git status --short --branch`
- `sed -n ... AGENTS.md docs/*.md package.json`
- Official Leaflet documentation/package lookup
- Official OpenStreetMap tile usage policy lookup
- `npm view leaflet version types typings dist-tags --json`
- `npm install leaflet@1.9.4`
- `find node_modules/leaflet -maxdepth 3 \( -name '*.d.ts' -o -name 'leaflet.css' \) -print`
- `npm install -D @types/leaflet`
- `npm run lint`
- `npm run build`
- `npm run start -- --port 3001`
- `curl -sS ... http://localhost:3001/`
- `curl -sS ... http://localhost:3001/view-trip/sample`
- `npm ls leaflet @types/leaflet --depth=0`
- `rg -n "leaflet|tile\\.openstreetmap|NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN|mapbox-gl|react-leaflet|GEOAPIFY_API_KEY|OPEN_ROUTER_API_KEY|CLERK_SECRET_KEY" app components lib docs package.json next.config.ts`

Results:
- `npm install leaflet@1.9.4` completed and reported 0 vulnerabilities.
- `npm install -D @types/leaflet` completed and reported 0 vulnerabilities.
- `npm run lint` passed after fixing a React refs rule in the Leaflet lifecycle code.
- `npm run build` passed with Next.js 16.3.2 and included `/view-trip/[tripId]`.
- Production `/` returned HTTP 200.
- Signed-out production `/view-trip/sample` returned HTTP 307 to Clerk sign-in, so protected trip-map rendering remains behind authentication.
- `npm ls` shows `leaflet@1.9.4` and `@types/leaflet@1.9.22`.
- Source scan found the tile URL only as an application-controlled constant and found no `mapbox-gl` or `react-leaflet` dependency/use.
- No Geoapify, OpenRouter, Clerk, Arcjet, or map secret values were printed or moved client-side.

Open issues:
- Authenticated browser verification still needs to be completed with a Clerk session and a saved trip: open a saved trip, confirm the Leaflet map renders, navigate away/back, resize the viewport, and confirm no duplicate-map or hydration errors appear under React Strict Mode.
- Public OSM standard tiles remain suitable for development and modest use only. Production launch should re-evaluate traffic and switch to an appropriate OSM-derived tile provider or self-hosted tiles if needed.

Next milestone:
- Milestone 26

## Milestone 26 - Leaflet Markers and Interaction

Changed:
- Added `lib/trips/map.ts` with pure helpers that build normalized map lookup requests from hotels and activities and deduplicate enriched places by `providerPlaceId`.
- Extended the place-enrichment client module with a shared multi-lookup hook so the map and trip cards reuse the same normalized `/api/place-enrichment` cache.
- Updated the Leaflet map to render one marker per unique canonical Geoapify-enriched place and skip places without verified provider coordinates.
- Used a project-owned Leaflet `divIcon` marker style so the app does not depend on default Leaflet marker image asset paths in the Next.js bundle.
- Built Leaflet popups with DOM text nodes for place name, day label, and formatted address. No AI or itinerary HTML is passed into `bindPopup` or `setContent`.
- Added card-to-map focus through each canonical place panel's `Show on map` button.
- Added marker-to-card focus and smooth scroll through `data-provider-place-id`, without making the card state drive another marker event loop.
- Cleaned up marker layers, marker listeners, marker refs, and the Leaflet map on data changes and unmount.
- Kept the OpenStreetMap attribution control visible and kept the app-controlled OSM tile URL.
- Documented marker, popup, and interaction boundaries in architecture and decisions docs.
- Did not add clustering, extra map plugins, arbitrary tile URLs, new secrets, or server-side map logic.

Commands run:
- `git status --short --branch`
- `sed -n ... AGENTS.md docs/*.md package.json`
- Official Leaflet marker, popup, `divIcon`, layer group, `fitBounds`, and `flyTo` documentation lookup
- `npm run lint`
- `node <<'NODE' ... marker helper smoke for 0, 1, 21, duplicate providerPlaceId, and missing coordinates ... NODE`
- `npm run build`
- `npm run lint && npm run build`
- `npm run start -- --port 3001`
- `curl -sS ... http://localhost:3001/`
- `curl -sS ... http://localhost:3001/view-trip/sample`
- `rg -n "bindPopup|setContent|dangerouslySetInnerHTML|innerHTML|divIcon|marker\\(|layerGroup|flyTo|fitBounds|scrollIntoView|tile\\.openstreetmap|NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN|react-leaflet|mapbox-gl|GEOAPIFY_API_KEY|OPEN_ROUTER_API_KEY|CLERK_SECRET_KEY" app components lib docs package.json`

Results:
- `npm run lint` passed cleanly.
- Marker helper smoke passed for 0 markers, 1 marker, 21 markers, repeated `providerPlaceId` deduplication, and malformed/missing coordinates being rejected before mapping.
- `npm run build` passed with Next.js 16.3.2 and included `/view-trip/[tripId]`.
- Production `/` returned HTTP 200.
- Signed-out production `/view-trip/sample` returned HTTP 307 to Clerk sign-in.
- Source scan found project-owned `divIcon`, marker/layer cleanup APIs, DOM-built popup binding, app-controlled OSM tile URL, and no `react-leaflet`, `mapbox-gl`, or public map-token requirement.
- No Geoapify, OpenRouter, Clerk, Arcjet, or map secret values were printed or moved client-side.

Open issues:
- Authenticated browser verification still needs a Clerk session and saved trip with enriched places: confirm 0-marker fallback, 1 marker, many markers, duplicate places, card-to-map focus, marker-to-card scroll, resize behavior, and navigation away/back without duplicate marker layers.
- Public OSM standard tiles remain suitable for development and modest use only. Production launch should re-evaluate traffic and switch to an appropriate OSM-derived tile provider or self-hosted tiles if needed.

Next milestone:
- Milestone 27

## Milestone 27 - UX Resilience

Changed:
- Added `lib/errors/user-safe-error.ts` as a small typed error model that separates user-safe messages from minimal internal diagnostic tags.
- Added unmount cancellation cleanup for create-trip conversational and final itinerary requests so stale responses do not update the UI after navigation/reset.
- Replaced client-side AI/save diagnostic console noise with user-safe retry messages that preserve collected requirements, generated itineraries, and failed-save state.
- Made Clerk Billing entitlement verification recoverable at the final itinerary server boundary. If premium entitlement cannot be checked, generation can continue for authenticated users and returns a safe access notice instead of crashing.
- Extended final itinerary access parsing and UI display to support that safe billing notice.
- Added per-card Geoapify enrichment retry controls that retry only the failed place lookup and do not regenerate the AI itinerary.
- Added AbortController support for direct place-enrichment card lookups and guarded aborted lookups from becoming sticky cache entries.
- Added Leaflet initialization and OpenStreetMap tile-load failure messages that keep itinerary text and canonical coordinates visible.
- Added a route-level error boundary for `/view-trip/[tripId]` so unexpected saved-trip render/load failures can be retried or navigated away from safely.

Commands run:
- `git status --short --branch`
- `sed -n ... AGENTS.md docs/*.md package.json`
- `rg -n "console\\.|throw new Error|fetch\\(|has\\(|quota|error" components app lib`
- `npm run lint`
- `npm run build`
- `npm run dev`
- `curl -s -o /tmp/place-enrichment.out -w "%{http_code} %{content_type}\\n" -X POST http://localhost:3000/api/place-enrichment ...`
- `curl -s -o /tmp/ai-itinerary.out -w "%{http_code} %{content_type}\\n" -X POST http://localhost:3000/api/ai-itinerary ...`
- `curl -s -o /tmp/view-trip.out -w "%{http_code} %{content_type}\\n" http://localhost:3000/view-trip/not-a-trip`

Results:
- `npm run lint` passed.
- `npm run build` passed with Next.js 16.3.2.
- Signed-out `/api/place-enrichment` returned HTTP 307 before any Geoapify lookup.
- Signed-out `/api/ai-itinerary` returned HTTP 307 before any Arcjet/OpenRouter work.
- Signed-out `/view-trip/not-a-trip` returned HTTP 307 to Clerk protection.
- No secret values, full auth tokens, full prompts, or Geoapify provider URLs were printed.
- No dependencies were added.

Open issues:
- Authenticated browser failure-path verification still needs a signed-in Clerk session and saved trips: test AI malformed/provider failures, Arcjet 429 quota UI, Convex save retry, Geoapify no-result/rate/auth failures, Leaflet tile failure, and billing entitlement unavailable behavior in the browser.
- Place-enrichment map/list bulk lookups still use shared promise deduplication and active-state cleanup. Direct card lookups have abort support; a future persistent enrichment cache can make bulk cancellation more granular if needed.

Next milestone:
- Milestone 28

## Milestone 28 - Security and Privacy Audit

Changed:
- Added `docs/SECURITY_REVIEW.md` with findings, fixes, verified controls, OSM tile policy notes, and remaining risks.
- Tightened Geoapify optional image normalization so only HTTPS image URLs enter the normalized provider contract.
- Tightened place-enrichment response parsing so non-HTTPS provider image URLs are rejected before UI state.
- Confirmed `.env*` files are ignored and no `.env*` files are tracked.
- Confirmed forbidden public place/map variables are absent by name: `NEXT_PUBLIC_GEOAPIFY_API_KEY`, `NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN`, `GOOGLE_PLACE_API_KEY`, and `NEXT_PUBLIC_GOOGLE_PLACE_API_KEY`.
- Confirmed active Mapbox and Google Places runtime assumptions are absent; remaining mentions are historical/superseded docs.
- Confirmed Convex owner authorization derives from Clerk/Convex identity and does not accept client-provided owner, user, email, premium, plan, or subscription flags as authorization.
- Confirmed Geoapify and Leaflet provider URLs are application/server-controlled constants and not client-supplied backend URLs.

Commands run:
- `git status --short --branch`
- `sed -n ... AGENTS.md docs/PROJECT_SPEC.md docs/ARCHITECTURE.md docs/DECISIONS.md docs/ENVIRONMENT.md docs/PROGRESS.md package.json`
- `git check-ignore -v .env.local .env .env.development .env.production`
- `git ls-files '.env*'`
- Official OpenStreetMap tile usage policy lookup
- `rg -n "(CLERK_SECRET_KEY|OPEN_ROUTER_API_KEY|OPEN_ROUTER_MODEL|GEOAPIFY_API_KEY|NEXT_PUBLIC_GEOAPIFY_API_KEY|NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN|GOOGLE_PLACE_API_KEY|NEXT_PUBLIC_GOOGLE_PLACE_API_KEY|CONVEX_DEPLOYMENT|CLERK_JWT_ISSUER_DOMAIN|sk-|pk_live|sk_live|sk_test|apiKey|secret|token|password)" ...`
- `rg -n "(dangerouslySetInnerHTML|innerHTML|insertAdjacentHTML|bindPopup|setContent|new URL\\(|fetch\\(|redirect\\(|router\\.push|window\\.location|href=|src=|backgroundImage|tileLayer|tile\\.openstreetmap|mapbox|Mapbox|NEXT_PUBLIC_MAPBOX|GOOGLE_PLACE|Geoapify|geoapify)" ...`
- `rg -n "(ownerIdentityKey|userId|user_id|email|isPremium|premium|planName|subscription|has\\(|auth\\.protect|getUserIdentity|tokenIdentifier)" ...`
- `rg -n "(BEGIN .*KEY|PRIVATE KEY|sk-[A-Za-z0-9]|sk_or|pk_live|sk_live|sk_test|AIza|eyJ[A-Za-z0-9_-]{20,}|password\\s*=|secret\\s*=|token\\s*=|apiKey\\s*=)" ...`
- `node --env-file=.env.local -e "... variable-name presence check without printing values ..."`
- `npm audit --audit-level=moderate`
- `npm run lint`
- `npm run build`

Results:
- No secret values were printed.
- `.env.local`, `.env`, `.env.development`, and `.env.production` are ignored by `.gitignore`.
- No `.env*` files are tracked by Git.
- Name-only environment check reported required configured variables present and forbidden public Geoapify/Mapbox/Google place variables missing.
- `npm audit --audit-level=moderate` reported 0 vulnerabilities.
- `npm run lint` passed.
- `npm run build` passed with Next.js 16.3.2.
- OSM policy review confirmed the current HTTPS standard tile URL and visible attribution are required, public tiles are best-effort/no-SLA, and bulk/preload/offline tile scraping is prohibited.

Open issues:
- If the OpenRouter key previously printed during Milestone 13 has not already been rotated, rotate it in OpenRouter and update `.env.local` and deployment environments.
- Authenticated browser testing is still needed for real Clerk sessions, Convex owner isolation, premium entitlement behavior, Arcjet exhaustion, Geoapify provider failures, and Leaflet tile failures.
- Public OSM standard tiles should be re-evaluated before production traffic; use an appropriate OSM-derived provider or self-hosted tiles if expected use exceeds modest interactive viewing.
- No separate Arcjet bot/security rule currently protects premium users. Future abuse controls should apply to both free and premium users.

Next milestone:
- Milestone 29

## Milestone 29 - Automated Tests

Changed:
- Added Vitest 4.1.11 as the smallest project test runner for Node-mode pure TypeScript tests.
- Added `vitest.config.mts` with a local `server-only` test alias so server-only modules can be imported by Node tests without changing production boundaries.
- Added `npm test` and `npm run test:watch` scripts.
- Added test commands to `README.md` and `AGENTS.md`.
- Added AI contract tests for valid conversational responses, invalid selectors, valid final itineraries, malformed itineraries, and day-count validation.
- Added create-trip state tests for validation, compact requirements, requirement updates, AI success transition, and final-readiness checks.
- Added mocked Geoapify adapter tests for successful geocoding/details, no result, malformed coordinates, auth/quota/provider errors, details failure fallback, and HTTPS-only image handling.
- Added pure billing access tests for free and premium account-status handling.
- Added pure map tests for providerPlaceId deduplication, coordinate validation, fixed HTTPS OSM tile config, fallback/canonical center selection, and marker popup text modeling.
- Moved Leaflet-facing constants and marker text data into `lib/trips/map.ts` so they can be tested without live OSM tile requests or browser map initialization.
- Kept Convex authorization test coverage limited to audit/static review. A full supported Convex function test pattern would require an additional dedicated Convex test harness dependency, so it was not added in this milestone.
- Did not add browser smoke automation because signed-in Clerk and Convex flows need a practical mocked auth/browser harness that is beyond the smallest runner setup.

Commands run:
- `git status --short --branch`
- `sed -n ... AGENTS.md docs/PROJECT_SPEC.md docs/ARCHITECTURE.md docs/DECISIONS.md docs/PROGRESS.md package.json`
- `rg --files -g '*test*' -g '*spec*' -g 'vitest.config.*' -g 'jest.config.*' -g 'playwright.config.*' -g 'cypress.config.*' -g 'tsconfig*.json'`
- `rg -n "(vitest|jest|playwright|cypress|node:test|describe\\(|it\\(|test\\()" . -g '!node_modules' -g '!.next' -g '!.git'`
- `npm view vitest version peerDependencies engines --json`
- `npm install -D vitest@4.1.11`
- `npm test`
- `npm audit --audit-level=moderate`
- `npm run lint`
- `npm run build`

Results:
- No real API keys were added to tests.
- Tests use fixtures and mocks; they do not call Geoapify, OpenStreetMap tiles, Clerk Billing, OpenRouter, Arcjet, Convex, or other external providers.
- `npm test` passed: 4 test files, 24 tests.
- `npm audit --audit-level=moderate` reported 0 vulnerabilities.
- `npm run lint` passed.
- `npm run build` passed with Next.js 16.3.2.

Open issues:
- Add Convex function-level tests later if a dedicated Convex test harness is approved.
- Add browser smoke automation later when a signed-in Clerk test strategy and mocked provider/data layer are defined.
- npm reported allow-scripts review warnings for `esbuild` and `unrs-resolver`; no script approval was performed.

Next milestone:
- Milestone 30

## Milestone 30 - Responsive + Accessibility + Performance

Changed:
- Added explicit labels, helper descriptions, and error associations for the generated source, destination, duration, and group-size form controls.
- Added accessible group labeling for budget and group-type selector button groups.
- Tightened the public header for narrow screens with wrapping, truncation, and non-shrinking auth controls.
- Reduced the default mobile/tablet Leaflet map height while preserving a larger desktop map.
- Made map focus transitions respect `prefers-reduced-motion`: map focus uses `setView` instead of `flyTo`, card scrolling uses automatic scrolling, and CSS transitions/animations are minimized for reduced-motion users.
- Confirmed existing protections for optional Geoapify images, OpenStreetMap attribution, Leaflet cleanup, popup text construction, and deduplicated place-enrichment requests remained intact.

Commands run:
- `git status --short --branch`
- `sed -n ... AGENTS.md docs/PROJECT_SPEC.md docs/ARCHITECTURE.md docs/DECISIONS.md docs/ENVIRONMENT.md docs/PROGRESS.md package.json`
- `npm ls @playwright/test playwright lighthouse --depth=0 || true`
- `which chromium; which chromium-browser; which google-chrome; which lighthouse; test -x '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' ...`
- `sed -n ... components/create-trip/generative-ui.tsx components/trips/trip-map.tsx components/trips/place-enrichment.tsx components/trips/trip-presentation.tsx components/trips/my-trips-dashboard.tsx components/trips/saved-trip-detail.tsx components/landing/site-header.tsx components/auth/auth-controls.tsx app/globals.css`
- `npm test`
- `npm run lint`
- `npm run build`
- `npm run dev`
- Headless Chrome responsive route/viewport check for `/`, `/pricing`, `/create-trip`, `/my-trips`, and `/view-trip/m30-smoke` at 360px, 768px, 1366px, and 1920px widths.

Results:
- `npm test` passed: 4 test files, 24 tests.
- `npm run lint` passed.
- `npm run build` passed with Next.js 16.3.2.
- Headless Chrome found no horizontal overflow on `/` or `/pricing` at phone, tablet, laptop, or wide desktop widths.
- Protected pages redirected to Clerk sign-in at all tested widths when no browser session was present, as expected.
- Lighthouse was not run because no local `lighthouse` package or command is installed, and this milestone does not allow adding dependencies.
- Playwright was not run because no local Playwright dependency is installed, and this milestone does not allow adding dependencies.

Open issues:
- Authenticated responsive browser testing still needs a signed-in Clerk session and saved trips: complete `/create-trip`, `/my-trips`, and `/view-trip/[tripId]` visual checks with real Convex data, including Leaflet map rendering, marker/card focus, and attribution readability.
- Lighthouse diagnostics can be added later if a performance audit dependency/tooling is approved.
- Public OpenStreetMap standard tiles remain for development/modest use; production traffic should re-evaluate tile-provider capacity before launch.

Next milestone:
- Milestone 31

## Milestone 31 - Production Build + Vercel Prep

Changed:
- Added Node.js `24.x` and npm `11.x` engine assumptions to `package.json` and lockfile metadata.
- Added `build:vercel` so Vercel can run Convex deploy before the Next.js production build while explicitly setting `NEXT_PUBLIC_CONVEX_URL` for the client bundle.
- Added `docs/PRODUCTION.md` with Vercel, Convex, Clerk, OpenRouter, Arcjet, Geoapify, Leaflet, OpenStreetMap, and post-deploy smoke checklists.
- Updated `docs/ENVIRONMENT.md` with `CONVEX_DEPLOY_KEY` as build/CI-only and reiterated that `.env.local` must not be copied to production.
- Updated `docs/DECISIONS.md` with production deployment decisions.
- Replaced the default Next.js README deployment text with a pointer to the project production checklist.
- Confirmed no Mapbox account/token production prerequisite remains.

Commands run:
- `git status --short --branch`
- `sed -n ... AGENTS.md docs/PROJECT_SPEC.md docs/ARCHITECTURE.md docs/DECISIONS.md docs/ENVIRONMENT.md docs/PROGRESS.md package.json`
- Official Convex Vercel deployment documentation lookup
- Official Convex `npx convex deploy` CLI documentation lookup
- Official Vercel Node.js runtime/version documentation lookup
- Official Next.js Node.js minimum documentation lookup
- Official Geoapify API key/security documentation lookup
- Official OpenStreetMap tile usage policy lookup
- `node --version && npm --version`
- `which vercel`
- `vercel --version`
- `rg --files -g 'vercel.json' -g '.vercel/**' -g 'next.config.*' -g '.gitignore' -g 'convex.json' -g 'README.md' -g 'tsconfig.json'`
- `rg -n "process\\.env\\.|NEXT_PUBLIC_|CLERK_|ARCJET_|OPEN_ROUTER_|GEOAPIFY_|CONVEX_" app components convex lib next.config.ts -g '!convex/_generated/**'`
- `git check-ignore -v .env.local .env .env.production .env.development`
- `git ls-files '.env*'`
- `rg -n "localhost|127\\.0\\.0\\.1|NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN|NEXT_PUBLIC_GEOAPIFY_API_KEY|GOOGLE_PLACE_API_KEY|NEXT_PUBLIC_GOOGLE_PLACE_API_KEY" ...`
- `npm install --package-lock-only`
- `npm test`
- `npm run lint`
- `npm run build`
- `npm audit --audit-level=moderate`
- `git diff --check`

Results:
- Local runtime checked: Node.js `v24.19.0`, npm `11.17.0`.
- Vercel CLI is installed: `58.0.0`. Authentication was not checked and no deploy was attempted.
- `npm install --package-lock-only` added no packages and reported 0 vulnerabilities; npm repeated existing allow-scripts review warnings for install-script packages.
- `.env.local`, `.env`, `.env.production`, and `.env.development` are ignored by `.gitignore`.
- No `.env*` files are tracked by Git.
- Active code does not contain localhost production dependencies.
- Active code does not require `NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN`, `NEXT_PUBLIC_GEOAPIFY_API_KEY`, `GOOGLE_PLACE_API_KEY`, or `NEXT_PUBLIC_GOOGLE_PLACE_API_KEY`.
- `npm test` passed: 4 test files, 24 tests.
- `npm run lint` passed.
- `npm run build` passed with Next.js 16.3.2.
- `npm audit --audit-level=moderate` reported 0 vulnerabilities.
- `git diff --check` passed.

Open issues:
- Vercel project is not deployed yet. Milestone 32 must perform the deploy only after dashboard variables are configured.
- `CONVEX_DEPLOY_KEY` must be generated in Convex and set in Vercel before `npm run build:vercel` can work in production.
- `CLERK_JWT_ISSUER_DOMAIN` must be set in the Convex production deployment environment.
- Clerk production origins, redirect URLs, and billing plan visibility must be verified against the final production domain.
- Geoapify production key restrictions depend on the account and hosting setup; configure the strongest available restrictions in Geoapify MyProjects without exposing the key.
- Public OpenStreetMap standard tiles are best-effort and suitable only for modest interactive traffic; production launch must choose a compliant tile alternative if expected traffic is higher.
- A clean `.next` deletion attempt was blocked by shell safety rules, so the successful local build used the normal `next build` output behavior.

Next milestone:
- Milestone 32

## Post-Milestone 31 My Trips Convex Auth Guard

Changed:
- Updated `/my-trips` dashboard to skip the owner-scoped Convex query until `useConvexAuth()` reports verified auth.
- Changed `trips:listCurrentUserTrips` to return a safe `unauthenticated` status if called without a verified Convex identity instead of throwing `ConvexError: UNAUTHENTICATED`.
- Synced the updated Convex function to the active development deployment.

Reason:
- The local app could show a Next.js error overlay from `trips:listCurrentUserTrips` when the page rendered before Convex had verified the Clerk token.

Commands run:
- `git status --short --branch`
- `sed -n ... docs/PROJECT_SPEC.md docs/ARCHITECTURE.md docs/DECISIONS.md docs/ENVIRONMENT.md docs/PROGRESS.md components/trips/my-trips-dashboard.tsx convex/trips.ts`
- `rg -n "useQuery\\(api\\.trips|useQuery\\(" components app tests`
- `npm test`
- `npm run lint`
- `npm run build`
- `npx convex dev --once`
- `git diff --check`

Results:
- `npm test` passed: 4 test files, 28 tests.
- `npm run lint` passed.
- `npm run build` passed with Next.js 16.3.2.
- `npx convex dev --once` completed and reported Convex functions ready.
- `git diff --check` passed.
- No secret values were printed.

Open issues:
- If `/my-trips` stays on the account-sync message after refresh/sign-in, the Clerk Convex integration/JWT template or active Convex auth configuration still needs to be fixed. Do not bypass Convex server identity checks.

Next milestone:
- Milestone 32

## Post-Milestone 31 User Profile Sync Auth Guard

Changed:
- Updated `UserProfileSync` to wait for both Clerk sign-in and verified Convex auth before calling `users:upsertCurrentUserFromIdentity`.
- Prevented the local Next.js error overlay caused by an unauthenticated Convex profile-sync mutation during auth startup or misconfiguration.

Reason:
- The local app could show `ConvexError: UNAUTHENTICATED` from `users:upsertCurrentUserFromIdentity` even though the mutation failure was recoverable and should not run until Convex auth is ready.

Commands run:
- `git status --short --branch`
- `sed -n ... docs/PROJECT_SPEC.md docs/ARCHITECTURE.md docs/DECISIONS.md docs/ENVIRONMENT.md docs/PROGRESS.md AGENTS.md package.json components/auth/user-profile-sync.tsx convex/users.ts`
- `npm test`
- `npm run lint`
- `npm run build`
- `git diff --check`

Results:
- `npm test` passed: 4 test files, 28 tests.
- `npm run lint` passed.
- `npm run build` passed with Next.js 16.3.2.
- `git diff --check` passed.
- No secret values were printed.

Open issues:
- If Convex auth never becomes verified, the profile sync now waits quietly; fix the Clerk Convex integration/JWT template named `convex` and active Convex auth configuration rather than bypassing server identity checks.

Next milestone:
- Milestone 32

## Post-Milestone 31 Convex Save Auth Fix

Changed:
- Synced Convex development deployment with `npx convex dev --once`.
- Confirmed the active development deployment exposes `trips:saveGeneratedTrip`.
- Updated the create-trip save flow so a stale `useConvexAuth()` false state no longer blocks saving when Clerk can issue the `convex` token.
- Added a separate user-safe message for the case where Clerk cannot issue the `convex` token at all.
- Added test coverage for the Clerk Convex token readiness branch.

Reason:
- The save flow was stopping before the mutation with "Convex could not verify the Clerk token." After syncing Convex, the client should allow a fresh Clerk `convex` token to proceed to the mutation instead of blocking on stale auth state.

Commands run:
- `npx convex dev --once`
- Name-only `.env.local` variable presence check
- `npx convex function-spec`
- `npm test`
- `npm run lint`
- `npm run build`
- `git diff --check`

Results:
- `npx convex dev --once` completed and reported Convex functions ready for the development deployment.
- `npx convex function-spec` confirmed `trips:saveGeneratedTrip` exists on the active development deployment.
- `npm test` passed: 4 test files, 28 tests.
- `npm run lint` passed.
- `npm run build` passed with Next.js 16.3.2.
- `git diff --check` passed.
- No secret values were printed.

Open issues:
- Browser sessions that were signed in before the Convex sync may need a refresh, or sign out/sign in, so Clerk issues a fresh `convex` token.
- If the UI says Clerk cannot issue the `convex` token, enable Clerk's Convex integration or JWT template named `convex` in the Clerk Dashboard.
- The visible Arcjet key from the IDE should be rotated in Arcjet and updated in local/Vercel environments.

Next milestone:
- Milestone 32

## Post-Milestone 31 Save Trip Reliability Fix

Changed:
- Added a small user-safe Convex trip-save error classifier.
- Updated `/create-trip` to wait for Convex-authenticated Clerk identity before calling the save mutation.
- Kept generated itineraries in client state on save failure and surfaced actionable messages for Convex auth, deployment/function sync, validation, and network failures.
- Added unit coverage for save readiness and common Convex save failure classification.

Reason:
- The create-trip page could show a generic save failure after successful itinerary generation when Convex could not verify Clerk auth or when the configured Convex deployment was out of sync.

Commands run:
- `git status --short --branch`
- `sed -n ... components/create-trip/create-trip-shell.tsx convex/trips.ts convex/schema.ts components/convex-client-provider.tsx convex/auth.config.ts`
- Official Convex Clerk auth documentation lookup
- `npm test`
- `npm run lint`
- `npm run build`
- `git diff --check`
- `NEXT_PUBLIC_CONVEX_URL=https://placeholder.convex.cloud npm run build:vercel`

Results:
- `npm test` passed: 4 test files, 27 tests.
- `npm run lint` passed.
- `npm run build` passed with Next.js 16.3.2.
- `git diff --check` passed.
- `npm run build:vercel` passed through the manual `NEXT_PUBLIC_CONVEX_URL` fallback path using a non-secret placeholder URL.
- No secret values were printed.

Open issues:
- If the save message says Convex auth cannot verify Clerk, confirm Clerk's Convex integration/JWT template named `convex`, set `CLERK_JWT_ISSUER_DOMAIN` on the active Convex deployment, then run `npx convex dev` locally or `npx convex deploy` for production.
- The visible Arcjet key from the IDE should be rotated in Arcjet and updated in local/Vercel environments.

Next milestone:
- Milestone 32

## Post-Milestone 31 Create-Trip AI Conversation Fix

Changed:
- Added `lib/ai/conversation-fallback.ts` with a deterministic server-side interviewer fallback for requirement collection.
- Updated `/api/ai-model` to return the fallback response when OpenRouter conversation calls fail, time out, return invalid output, or are missing configuration.
- Added test coverage for fallback selector progression.

Reason:
- The create-trip page could become stuck with "Assistant response unavailable" during requirement collection if the AI conversation provider rejected the request or returned unsupported structured output.

Commands run:
- `git status --short --branch`
- `sed -n ... app/api/ai-model/route.ts components/create-trip/create-trip-shell.tsx components/create-trip/create-trip-flow.ts lib/ai/openrouter.ts lib/ai/conversation.ts lib/ai/contract.ts`
- Name-only `.env.local` presence check for AI, Clerk, Convex, and Arcjet variables
- `npm test`
- `npm run lint`
- `npm run build`

Results:
- `npm test` passed: 4 test files, 25 tests.
- `npm run lint` passed.
- `npm run build` passed with Next.js 16.3.2.
- No secret values were printed.

Open issues:
- Final itinerary generation still requires a working `OPEN_ROUTER_API_KEY` and `OPEN_ROUTER_MODEL`.
- The visible Arcjet key from the IDE should be rotated in Arcjet and updated in local/Vercel environments.

Next milestone:
- Milestone 32

## Post-Milestone 31 Vercel Build Fix

Changed:
- Added `vercel.json` so Vercel uses `npm run build:vercel` instead of the default plain `npm run build`.
- Added an explicit Vercel install command of `npm ci` so dependency installation follows the committed lockfile.
- Replaced the direct Convex deploy package script with `scripts/vercel-build.mjs`.
- The Vercel build script now supports two deployment paths:
  - preferred: `CONVEX_DEPLOY_KEY` is set, so Convex deploys and injects `NEXT_PUBLIC_CONVEX_URL`;
  - fallback: `NEXT_PUBLIC_CONVEX_URL` is set manually, so Next.js builds while Convex functions are assumed to be deployed separately.
- If neither Convex variable is configured, the build fails early with a concise configuration message.
- Clarified the Convex client missing-URL error so Vercel build failures point to `CONVEX_DEPLOY_KEY` and the Convex-aware build command.
- Updated `docs/PRODUCTION.md` to explain that `NEXT_PUBLIC_CONVEX_URL` is injected by `convex deploy`, dashboard build-command overrides must also use `npm run build:vercel`, dashboard install-command overrides should use `npm ci`, and Vercel should redeploy without build cache after changing build settings.

Reason:
- Vercel deployment logs showed `npm run build` was being used directly, so `NEXT_PUBLIC_CONVEX_URL` was missing during prerendering of `/_not-found`.

Commands run:
- `git status --short --branch`
- `sed -n ... AGENTS.md docs/PROJECT_SPEC.md docs/ARCHITECTURE.md docs/DECISIONS.md docs/ENVIRONMENT.md docs/PROGRESS.md package.json`
- Official Vercel `vercel.json` build command documentation lookup
- Official Convex Vercel deployment documentation lookup
- `npm ci`
- `node --check scripts/vercel-build.mjs`
- `npm test`
- `npm run lint`
- `npm run build`
- `NEXT_PUBLIC_CONVEX_URL=http://127.0.0.1:3210 npm run build:vercel`
- `env -u CONVEX_DEPLOY_KEY -u NEXT_PUBLIC_CONVEX_URL node scripts/vercel-build.mjs; exit_code=$?; printf 'expected_exit=%s\n' "$exit_code"; test "$exit_code" -eq 1`
- `node -e "JSON.parse(require('node:fs').readFileSync('vercel.json','utf8')); console.log('vercel.json valid JSON')"`

Results:
- `npm ci` passed locally on Node.js 24/npm 11; the visible Vercel `eslint` line is a warning, not a fatal error.
- `node --check scripts/vercel-build.mjs` passed.
- `npm test` passed: 4 test files, 24 tests.
- `npm run lint` passed.
- `npm run build` passed with Next.js 16.3.2.
- `npm run build:vercel` passed through the manual `NEXT_PUBLIC_CONVEX_URL` fallback path using a non-secret local placeholder URL.
- The no-Convex-config path exits with code 1 and prints only variable names, not values.
- `vercel.json` is valid JSON.
- No deployment was run and no secret values were printed.

Open issues:
- Preferred Vercel setup: configure `CONVEX_DEPLOY_KEY` so Convex deploys during `npm run build:vercel`.
- Fallback Vercel setup: configure `NEXT_PUBLIC_CONVEX_URL` manually only if Convex functions are deployed separately.
- If the Vercel dashboard has an explicit Build Command override, set it to `npm run build:vercel` or remove the override so `vercel.json` controls it.
- If the Vercel dashboard has an explicit Install Command override, set it to `npm ci` or remove the override so `vercel.json` controls it.

Next milestone:
- Milestone 32

## UI Prompt-07 Generation, Save, and Navigation Transition

Changed:
- Polished the READY_FOR_FINAL presentation without changing the final itinerary API, AI contracts, quota enforcement, Convex save mutation, idempotency key, or saved-trip navigation.
- Added a pure controller-derived final presentation-state mapper for ready, generating, quota blocked, generation error, generated awaiting save, saving, save error, and saved/navigating.
- Updated the final generation card to use target-like light treatment, compact orange loading emphasis, truthful copy, no fake progress, and real disabled button states.
- Reworked quota/access presentation into a non-destructive product notice with the existing `/pricing` route.
- Split generation failure and save failure treatments so retry generation and retry save remain semantically distinct.
- Updated the right context panel to reflect generation/save progress from existing controller state only, without fake maps, coordinates, hotels, or provider data.
- Added focused unit coverage for final presentation-state mapping.
- Recorded reusable UI redesign rules for generation, quota, save, and automatic navigation states.

Verification:
- Target screenshots inspected from `UI's ss`, including the final generation transition reference at `Screenshot 2026-08-31 at 1.26.02 PM.png`.
- `npm test` passed: 9 test files, 86 passed, 2 skipped.
- `npm run lint` passed.
- `npx tsc --noEmit` passed.
- `npm run build` passed with Next.js 16.3.2.
- `git diff --check` passed.
- Rendered authenticated browser verification was unavailable in this Codex environment because no browser automation/session tool was exposed and Playwright is not installed. A local Chrome executable exists, but it cannot safely drive an authenticated Clerk `/create-trip` session from the CLI.

Next milestone:
- UI Prompt-08: itinerary card/detail presentation, while keeping saved-trip enrichment and map contracts intact.

## UI Prompt-08 Generated Itinerary Content Redesign

Changed:
- Reworked saved trip content so `TripPresentation` renders the primary target-like trip heading with source/destination emphasis and a compact metadata row.
- Redesigned hotel cards into image-forward two-column responsive cards using the existing safe place-enrichment image pipeline and stable fallbacks.
- Redesigned day sections with a subtle timeline rail, orange day markers, stronger day headings, and responsive activity card grids.
- Redesigned activity cards with image-first layout, time labels, estimated-cost metadata, best-time metadata when the schema exposes it, place details, enrichment state, and explicit map actions.
- Replaced whole-card activity map activation with a real `View on Map` button while preserving `data-map-point-id` and existing focus callbacks.
- Kept map internals, Leaflet lifecycle, marker IDs, Geoapify normalization, AI schemas, Convex functions/schema, auth, quota, and billing unchanged.
- Updated image fallbacks to remain stable, light, and non-fabricated when no safe provider image is available.

Verification:
- Target itinerary screenshots inspected from `UI's ss`, including the hotel/day card references at `Screenshot 2026-08-31 at 1.26.15 PM.png` and `Screenshot 2026-08-31 at 1.26.54 PM.png`, plus map-action references at `1.27.02 PM` and `1.27.06 PM`.
- `npm test` passed: 9 test files, 86 passed, 2 skipped.
- `npm run lint` passed.
- `npx tsc --noEmit` passed.
- `npm run build` passed with Next.js 16.3.2.
- `git diff --check` passed.
- Rendered authenticated browser verification was unavailable in this Codex environment because no browser automation/session tool was exposed and Playwright/Puppeteer are not installed. A local Chrome executable exists, but it cannot safely drive an authenticated Clerk `/view-trip/[tripId]` session from the CLI.

Next milestone:
- UI Prompt-09: Leaflet map presentation and map interaction styling, without changing provider contracts.

## UI Prompt-09 Leaflet Map Experience

Changed:
- Redesigned the saved-trip Leaflet panel into a larger rounded map surface with
  target-like framing, route header, status strip, legend, and stable map height
  across desktop, tablet, and mobile breakpoints.
- Reworked project-owned `L.divIcon` markers toward compact brand-orange visual
  treatment, with origin/destination/hotel variants and an obvious selected
  marker ring, scale, and shadow.
- Restyled marker popups through DOM-created content and scoped Leaflet CSS,
  keeping textContent-based title, metadata, address, and optional safe image
  rendering.
- Preserved canonical Geoapify coordinate use, invalid/outlier/dedupe filtering,
  one-point centering, multi-point `fitBounds`, global fallback state, OSM tile
  URL, and OSM attribution.
- Preserved card/map synchronization: hotel and activity `View on Map` selects
  the stable map-point id, opens/focuses the marker, and marker clicks select
  and scroll the matching card.
- Added scroll-margin compatibility for selected trip cards and documented
  durable map rules in `docs/UI_REDESIGN.md`.

Verification:
- Target map screenshots inspected from `UI's ss`, especially
  `Screenshot 2026-08-31 at 1.27.02 PM.png`,
  `Screenshot 2026-08-31 at 1.27.06 PM.png`,
  `Screenshot 2026-08-31 at 1.27.30 PM.png`, and
  `Screenshot 2026-08-31 at 1.27.35 PM.png`.
- `npm test` passed: 9 test files, 86 passed, 2 skipped.
- `npm run lint` passed.
- `npx tsc --noEmit` passed.
- `npm run build` passed with Next.js 16.3.2.
- Rendered browser verification was unavailable in this Codex environment: the
  browser skill is present, but its required Node REPL execution tool was not
  exposed, and local Playwright/Puppeteer packages are not installed.

Next milestone:
- UI Prompt-10: saved-trip page composition/layout after the map polish is
  committed.

## UI Prompt-10 Saved Trip Workspace

Changed:
- Reorganized saved trip detail rendering into a single responsive
  `TripPresentation` tree with the existing itinerary content on the left and
  one existing `TripMapSection` on the right at wide desktop sizes.
- Added a wide-desktop split of roughly 60% itinerary to 40% map using normal
  document scrolling, with the map column sticky below the global app header.
- Kept tablet and smaller layouts stacked to avoid cramped columns, with the
  mobile map in normal document flow after the trip header and before itinerary
  cards so `View on Map` remains reachable.
- Made hotel and activity grids container-aware so cards can remain two-up when
  readable and collapse naturally in the narrower itinerary column.
- Made the UI-09 map panel accept a tiny sticky-layout sizing mode without
  changing Leaflet initialization, markers, popups, providers, coordinates, or
  map ids.
- Kept desktop `View on Map` from scrolling the page when the sticky map is
  already visible, while preserving stacked-layout scrolling to the map.
- Restyled saved-trip loading/unavailable states as compact app panels and kept
  Convex query ownership and route semantics unchanged.

Verification:
- Target saved-trip screenshots inspected from `UI's ss`, especially the
  itinerary/map split references at `Screenshot 2026-08-31 at 1.27.35 PM.png`,
  `Screenshot 2026-08-31 at 1.27.02 PM.png`,
  `Screenshot 2026-08-31 at 1.27.06 PM.png`, plus card-width references at
  `Screenshot 2026-08-31 at 1.26.15 PM.png` and
  `Screenshot 2026-08-31 at 1.26.54 PM.png`.
- `npm test` passed: 9 test files, 86 passed, 2 skipped.
- `npm run lint` passed.
- `npx tsc --noEmit` passed.
- `npm run build` passed with Next.js 16.3.2.
- Rendered browser verification was unavailable in this Codex environment: the
  browser skill is present, but its required Node REPL execution tool was not
  exposed, and local Playwright/Puppeteer packages are not installed.

Next milestone:
- UI Prompt-11: My Trips page redesign.

## UI Prompt-11 My Trips Dashboard

Changed:
- Redesigned `/my-trips` into a cleaner dashboard with a simple page heading,
  broad shared app-container spacing, and no duplicate in-page primary Create
  Trip CTA when saved trips exist.
- Rebuilt saved trip cards as whole-card links with large 16:10 destination
  imagery, strong `source -> destination` route titles, restrained card shadow,
  subtle hover/focus treatment, and concise duration/budget metadata.
- Preserved the existing owner-scoped Convex query, newest-first server order,
  persisted trip ids, and `/view-trip/${tripId}` route construction.
- Kept the existing destination-cover enrichment request pattern at one request
  per rendered trip card and reused the safe `ExternalImageFrame` renderer.
- Added a backwards-compatible optional image fallback description so cards can
  show the destination name without fabricating photography or widening image
  hosts.
- Updated loading, empty, account-sync, and route error states to use polished
  app panels and matching card-shaped skeletons.
- Added focused unit coverage for dashboard card href, duration grammar, and
  established budget label formatting.

Verification:
- Target My Trips screenshot inspected from `UI's ss`, especially
  `Screenshot 2026-08-31 at 1.27.30 PM.png`, plus surrounding card/detail
  references for image scale and route hierarchy.
- `npm test` passed: 10 test files, 89 passed, 2 skipped.
- `npm run lint` passed.
- `npx tsc --noEmit` passed.
- `npm run build` passed with Next.js 16.3.2.
- Rendered browser verification was unavailable in this Codex environment: the
  browser skill is present, but its required Node REPL execution tool was not
  exposed, and local Playwright/Puppeteer packages are not installed.

Next milestone:
- UI Prompt-12.

## UI Prompt-12 Pricing, Auth Surfaces, and Secondary App States

Changed:
- Redesigned `/pricing` as a centered public pricing surface with factual
  billing-boundary copy, a framed live Clerk `PricingTable`, and real-route
  Create Trip recovery/continuation.
- Preserved Clerk as the source of truth for all plan names, prices, checkout,
  subscription state, and account billing management.
- Wrapped sign-in and sign-up in a shared product auth shell using the existing
  `BrandLogo`, centered page hierarchy, and no full app navigation clutter.
- Added a small Clerk appearance configuration through supported `appearance`
  props for auth components only, keeping Clerk fields, verification, social
  auth, legal links, routing, and redirects untouched.
- Introduced one presentational `AppStatePanel` primitive for repeated loading,
  empty, error, not-found, unavailable, and account-sync panels.
- Added a simple root `not-found.tsx` with safe Page not found copy and real
  `/` plus `/create-trip` actions.
- Restyled saved-trip unavailable states, My Trips account-sync/empty states,
  and route error pages around the shared panel without changing queries,
  auth checks, retry callbacks, or route ownership.
- Added durable auth/pricing/state guidance to `docs/UI_REDESIGN.md`.

Verification:
- Target screenshots in `UI's ss` were inspected for reusable visual language;
  no dedicated pricing/auth screenshots were present, so pricing/auth styling
  was inferred from the established light Poppins/orange product system.
- `npm test` passed: 10 test files, 89 passed, 2 skipped.
- `npm run lint` passed.
- `npx tsc --noEmit` passed.
- `npm run build` passed with Next.js 16.3.2.
- Rendered browser verification was unavailable in this Codex environment: the
  browser skill is present, but its required JavaScript execution hook was not
  exposed, and local Playwright/Puppeteer packages are not installed.

Next milestone:
- UI Prompt-13: focused responsive behavior audit.

## Provider Migration Step 2 - Isolated GroqCloud Validation

Completion pass:
- Added a server-only GroqCloud adapter using the existing OpenAI JavaScript
  SDK, the official OpenAI-compatible Groq base URL, configurable
  `GROQ_MODEL`, a 30-second timeout, and no automatic retries.
- Added an authenticated `/api/groq-smoke` route that checks configured-model
  availability before making one tiny strict-schema request and one request
  against the unchanged conversational response schema.
- Kept the shared conversational and final-itinerary schemas unchanged. Their
  optional properties are not compatible with Groq `strict: true` as written,
  so the existing-schema smoke uses documented `strict: false` behavior plus
  the existing runtime parser.
- Added mocked adapter coverage for configuration, request construction,
  structured output, parsing, schema validation, empty/truncated responses,
  sanitized provider failures, rate limiting, timeout handling, and model
  availability.
- Excluded OpenRouter headers, provider-routing options, and reasoning options
  from the Groq adapter. No dependency was added.
- Preserved OpenRouter as the production provider for both `/api/ai-model` and
  `/api/ai-itinerary`; no frontend, Convex, Clerk, Geoapify, or Leaflet behavior
  changed.

Verification:
- The configured Groq model matched the migration target and was accessible to
  the configured account.
- One live tiny `strict: true` response was accepted and runtime-validated.
- One live unchanged conversational-schema response using `strict: false` was
  accepted, parsed as JSON, passed `parseConversationalStepResponse`, and
  returned `nextUISelector: source`.
- The focused adapter suite passed 13 tests; the complete verification results
  are recorded in the Step 2 implementation report.

Next:
- Provider Migration Step 3 may evaluate staged production integration. This
  milestone does not cut either production AI route over from OpenRouter.

## Provider Migration Step 3 - GroqCloud Conversation Cutover

Completion pass:
- Added `runGroqConversationStep` to the server-only Groq adapter using the
  existing OpenAI SDK, configurable `GROQ_MODEL`, Chat Completions,
  `temperature: 0`, `max_completion_tokens`, a 30-second timeout, and no
  automatic retries.
- Kept the shared conversational schema unchanged and sent it with
  `strict: false`; JSON parsing and `parseConversationalStepResponse` remain
  mandatory before the adapter can return success.
- Switched only `/api/ai-model` from `runOpenRouterConversationStep` to
  `runGroqConversationStep`. The route URL, Clerk-first authentication, request
  parser, interview prompt, route-side requirement/selector normalization,
  response envelope, and deterministic fallback remain unchanged.
- Propagated browser request cancellation together with the existing bounded
  provider timeout using a combined abort signal.
- Preserved HTTP-200 deterministic fallback behavior for configuration,
  provider, timeout, rate-limit, invalid-JSON, schema-validation, empty, and
  truncated-output failures. No request is retried or sent to OpenRouter.
- Added dedicated route coverage for authentication ordering, invalid input,
  one-call Groq success, normalized updates/selectors, review-only completion,
  every provider failure class, secret sanitization, and absence of
  conversational or final OpenRouter calls.
- Preserved `/api/ai-itinerary` on OpenRouter and made no frontend, Convex,
  Clerk, billing, Geoapify, Leaflet, persistence, shared-contract, or dependency
  changes.

Verification:
- Focused Groq adapter and route checks passed before the complete project
  verification gate.
- The complete automated and live verification results are recorded in the
  Step 3 implementation report.

Next:
- Provider Migration Step 4 may separately validate final-itinerary generation
  on GroqCloud. This milestone does not migrate `/api/ai-itinerary` or remove
  OpenRouter.

## Provider Migration Step 4A - Isolated GroqCloud Final Validation

Implementation pass:
- Added a Groq-only strict final wire schema without changing the canonical
  `finalItineraryResponseSchema`. Every wire property is required, every object
  is closed, and application-optional values use documented nullable unions.
- Added a pure, non-mutating wire normalizer that removes only legitimate null
  placeholders. Unknown and forbidden provider/map fields remain present so the
  existing runtime parser rejects them.
- Added isolated `runGroqFinalItinerary` generation using Chat Completions,
  `strict: true`, `temperature: 0.4`, low Groq reasoning effort, a 90-second
  timeout, no retries, safe usage/rate-limit metrics, the canonical final parser,
  and the canonical duration validator.
- Added a Groq-specific output budget of
  `min(4800, 1200 + durationDays * 500)` completion tokens. The cap is below the
  documented 8K Free Plan organization TPM limit so prompt/input tokens retain
  headroom, but larger durations remain unsuitable for a single response.
- Added 17 isolated final adapter/schema tests and an explicitly guarded live
  validation test. Normal tests perform no provider calls.
- Preserved `/api/ai-model` on Groq and `/api/ai-itinerary` on OpenRouter. No
  frontend, Convex, Clerk, billing, Geoapify, Leaflet, persistence, shared final
  contract, environment, or dependency changes were made.

Verification:
- The isolated final tests and existing Groq adapter tests passed before live
  validation.
- The single authorized 1-day live request returned a sanitized adapter failure
  before application validation completed. The initial harness did not retain
  the normalized failure code or usage metrics, and no retry was made.
- The 3-day live request was not attempted because Test A did not pass:
  `TEST_B_DEFERRED_RATE_LIMIT_SAFETY`.
- The guarded harness now records only safe normalized failure metadata for any
  future explicitly authorized run; it does not expose provider bodies, headers,
  prompts, reasoning, or secrets.

Next:
- Keep final generation on OpenRouter. A future validation milestone must obtain
  a successful 1-day Groq result and measured usage before any Step 4B cutover
  strategy is approved.

## Provider Migration Step 4A.1 - One-Day Groq Final Diagnostic

- Reduced the isolated Groq final wire schema to the currently documented
  strict structured-output subset and added recursive audit coverage for all
  eight object nodes and three `anyOf` branches.
- Removed `reasoning_effort` only from the isolated final request because its
  combination with strict structured output is not explicitly documented.
- Added sanitized final-call stage, status, provider category/type, finish,
  retry, usage-stage, and rate-limit diagnostics; public production errors and
  routes remain unchanged.
- The pre-live lint, 45 focused tests, and TypeScript checks passed. The model
  was accessible, then the only 1-day generation attempt returned HTTP 400
  `request_rejected` / `invalid_request_error` at `PROVIDER_REQUEST`, with no
  provider content. No retry or 3-day request was made.
- `/api/ai-model` remains on Groq and `/api/ai-itinerary` remains on OpenRouter.

Next:
- Investigate the rejected strict schema offline before authorizing another
  live final-generation request. Do not cut over final generation yet.

## Provider Migration Step 4A.2 - Strict-Schema Isolation Harness

- Added an explicitly guarded, no-retry Groq schema-probe harness covering a
  known-good control, nullable string, the current nullable enum, its documented
  `anyOf` alternative, the discriminated place shape, the exact production
  place subtree, and the full current wire schema.
- Added offline coverage for the exact probe schemas and bounded diagnostic
  sanitization. Normal `npm test` runs make no live provider requests.
- Ran the guarded harness once with a hard six-generation-request ceiling. The
  test completed, but the runner suppressed its passing-test diagnostic lines,
  so the exact probe outcomes and request count were not recoverable locally.
  No second live run was made under the milestone request ceiling.
- Hardened future probe reporting to write only the sanitized result records
  directly to the test process diagnostic stream.
- The production Groq wire schema, normalizer, final adapter, shared contract,
  and both production route assignments remain unchanged because no rejected
  construct plus accepted replacement was conclusively captured.

Next:
- With a newly authorized request budget, run the hardened schema-probe harness
  once and preserve its sanitized result records before considering a wire
  schema change.

## Provider Migration Step 4A.2R - Durable Strict-Schema Probe Re-run

- Added append-only sanitized JSONL evidence capture at
  `/tmp/groq-schema-probe-report.jsonl`, strict record parsing, durable request
  counting, sequential stop decisions, and rate-limit safety fields. Offline
  persistence and sanitization coverage passed before the live run.
- Made exactly one new live Groq generation request. Probe 0, the previously
  proven strict closed-object control, returned HTTP 400
  `invalid_request_error` / `json_validate_failed`; the bounded provider message
  reported JSON validation failure without a schema path or rejected keyword.
- Stopped immediately as required. No nullable, enum, `anyOf`, place-subtree,
  full-schema, or real itinerary request was made. The JSONL file contains
  exactly one record, matching the one provider request attempted.
- Classified the result as `CONTROL_FAILURE`, indicating a provider/model-run
  regression or generation failure rather than evidence against a final wire
  schema construct. Remaining token allowance was 7,684 of 8,000 TPM with a
  three-second reset, so rate limiting was not the cause.
- No production wire-schema, shared-contract, adapter, route, frontend, or
  provider-routing change was applied. Final itinerary generation remains on
  OpenRouter.

Next:
- Re-establish a passing tiny strict control with Groq before resuming final
  schema bisection.

## Provider Migration Step 4A.2S - Historical Strict-Control Reproduction

- Reconstructed the successful Step-2 strict capability request from commit
  `c99b866` and the unchanged production helper: Chat Completions, the closed
  `ok`/`message` schema with `message.minLength: 1`, strict mode, the original
  system/user messages, 256 completion tokens, omitted temperature,
  `reasoning_effort`, and `include_reasoning`, 30-second timeout, and no retries.
- Compared it with the failed Step-4A.2R control. The actual differences were
  messages, schema name, `minLength: 1`, explicit temperature 0, 128 rather
  than 256 completion tokens, and direct test-client response handling.
- Added test-only, bounded `failed_generation` classification and append-only
  evidence at `/tmp/groq-strict-control-report.jsonl`. Reasoning traces are not
  previewed, and secrets, headers, account metadata, and raw provider bodies are
  not persisted.
- Made exactly two new tiny control requests. The exact historical 256-token
  request succeeded with HTTP 200, `stop`, 209 input tokens, 93 output tokens,
  and 302 total tokens. The one-variable differential changed only
  `max_completion_tokens` to 128 and also succeeded with HTTP 200, `stop`, 209
  input tokens, 110 output tokens, and 319 total tokens.
- Both records had no `failed_generation`. The two JSONL records matched the two
  provider requests, and no retry occurred. The 128-token budget alone is
  therefore not the prior control failure's cause; the exact cause remains
  `UNKNOWN` among the remaining request differences or provider intermittency.
- No final schema or itinerary request was sent. No production wire schema,
  shared contract, provider route, frontend, Convex, or OpenRouter behavior was
  changed.

Next:
- Resume strict-schema validation using the now-proven historical control
  configuration as the baseline.

## Provider Migration Step 4A.2T - Baseline-Locked Strict-Schema Phase 1

- Locked all three probes to the recovered Step-2 request configuration:
  Chat Completions, `openai/gpt-oss-20b`, the historical system/user messages
  and schema name, strict mode, 256 completion tokens, omitted temperature and
  reasoning fields, a 30-second timeout, and no retries.
- Added offline fixtures and deterministic request snapshots for the unchanged
  historical control, a nullable `message` type union that preserves
  `minLength: 1`, and an independently derived minimal `anyOf` string/null
  variant. Tests prove B and C differ from A only at the schema field.
- Added narrowly scoped test-only schema/validator injection to the existing
  strict capability helper. Production callers supply neither option, and
  mocked request inspection confirms the outgoing request changes only at the
  intended response schema.
- Made exactly three sequential live requests with stop-on-failure behavior.
  Probe A passed with HTTP 200, `stop`, and token usage 209/127/336. Probe B
  passed with HTTP 200, `stop`, and usage 211/86/297. Probe C passed with HTTP
  200, `stop`, and usage 218/74/292. Every response parsed and passed its
  runtime validator; no retry, provider error, or `failed_generation` occurred.
- Persisted exactly three sanitized records for three provider requests at
  `/tmp/groq-strict-schema-phase1.jsonl`. No rate-limit headers were available
  on the successful SDK responses, so those fields are explicitly null.
- This establishes acceptance of the tested tiny nullable union and minimal
  `anyOf` constructs under the historical baseline. It does not identify the
  Step-4A.2R failure or validate the production final schema.
- Preserved `/api/ai-model` on Groq and `/api/ai-itinerary` on OpenRouter. No
  final wire schema, shared application contract, final route, frontend,
  Convex, dependency, or itinerary-generation behavior changed.
- Final verification passed: 187 offline tests with 8 opt-in tests skipped,
  ESLint, strict TypeScript, the Next.js 16.3.2 production build, and whitespace
  validation for tracked and newly added files.

Next:
- If separately authorized, validate one additional isolated final-schema
  subtree at a time using this locked request baseline. Do not cut the final
  production route over yet.

## Provider Migration Step 4A.2U - Nullable Enum Strict-Schema Validation

- Reused the exact accepted Step-4A.2T nullable-string fixture and locked
  request configuration: Chat Completions, `openai/gpt-oss-20b`, historical
  messages and schema name, strict mode, 256 completion tokens, omitted
  temperature and reasoning fields, 30-second timeout, and no retries.
- Added a candidate derived directly from that control whose only structural
  difference is `properties.message.enum: ["Confirmed", null]`. The nullable
  type union and `minLength: 1` remain unchanged.
- Confirmed against the current Groq Structured Outputs documentation that the
  model supports strict mode and that enum and nullable union constructs are in
  the documented supported subset.
- Added offline fixture, complete-request equality, exact schema-diff, response
  validation, stop-sequence, diagnostic parsing, persistence, and sanitization
  coverage. The enum validator accepts both `"Confirmed"` and `null`, and
  rejects unsupported strings, empty strings, and unexpected properties.
- Made exactly two sequential live requests. The nullable-string control passed
  with HTTP 200, `stop`, and token usage 211/140/351. The nullable-enum probe
  passed with HTTP 200, `stop`, and usage 217/164/381. Both outputs parsed and
  passed runtime validation; no retry, provider error, or `failed_generation`
  occurred.
- Preserved the three-record Phase-1 report and persisted exactly two new
  sanitized records for two requests at
  `/tmp/groq-strict-schema-phase2.jsonl`. Successful responses exposed no
  rate-limit headers, so those fields are explicitly null.
- This establishes acceptance of the tested tiny nullable enum under the
  locked baseline. It does not identify the Step-4A.2R failure, validate nested
  place objects, validate the full final schema, or authorize production
  cutover.
- Preserved `/api/ai-model` on Groq and `/api/ai-itinerary` on OpenRouter. No
  production adapter, final wire schema, shared contract, route, frontend,
  Convex, dependency, or itinerary-generation behavior changed.
- Final verification passed: 193 offline tests with 9 opt-in tests skipped,
  ESLint, strict TypeScript, the Next.js 16.3.2 production build, and whitespace
  validation for tracked and newly added files.

Next:
- If separately authorized, validate the smallest discriminated strict object
  used by the place wire shape before testing any larger subtree. Do not run a
  full final-itinerary request or change production routing.

## Provider Migration Step 4A.2V - Minimal Discriminated Place Validation

- Recovered the exact `specific_place` branch from
  `itinerary[].activities[].place.anyOf[0]` in the isolated Groq wire schema.
  Its `kind` discriminator uses enum value `specific_place`; the closed object
  requires `kind`, `name`, `addressHint`, `areaHint`, `originHint`, and
  `destinationHint`, with all four hint fields represented as nullable strings.
- Reused the exact successful Step-4A.2U nullable-enum fixture as the control.
  The candidate preserved `ok` and `message`, added only the extracted place
  branch at root `properties.place`, and added `place` to the root `required`
  array. All non-schema request settings remained locked to the historical
  Chat Completions configuration.
- Added offline coverage for exact wire-branch provenance, closed/fully required
  nested structure, complete request equality, structural diffs, correct and
  incorrect discriminators, missing and unexpected fields, invalid messages,
  stop-on-failure behavior, and sanitized durable diagnostics.
- Made exactly two sequential live requests. The nullable-enum control passed
  with HTTP 200, `stop`, and usage 217/103/320. The minimal place probe returned
  HTTP 400 `invalid_request_error` / `json_validate_failed`, with no retry,
  finish reason, response usage, or parseable output available.
- Probe B retained 7,214 of 8,000 available tokens with a six-second reset. Its
  `failed_generation` field was present but empty and contained no token-limit
  marker. This is generation-time JSON-validation evidence rather than an
  explicit rejected-schema-keyword diagnostic.
- Classified the minimal place result as `MINIMAL_PLACE_OBJECT_SUSPECT`, not as
  global incompatibility. The locked historical prompt does not request a
  place object, so prompt/schema mismatch or stochastic output remains a
  material confounder alongside possible nested-structure sensitivity.
- Preserved earlier evidence and wrote exactly two sanitized records for two
  requests to `/tmp/groq-strict-schema-phase3.jsonl`.
- Preserved `/api/ai-model` on Groq and `/api/ai-itinerary` on OpenRouter. No
  production adapter, final wire schema, shared contract, route, frontend,
  Convex, dependency, or itinerary-generation behavior changed.
- Final verification passed: 206 offline tests with 10 opt-in tests skipped,
  ESLint, strict TypeScript, the Next.js 16.3.2 production build, and whitespace
  validation for tracked and newly added files.

Next:
- Do not advance to the complete place subtree. If separately authorized,
  reproduce this minimal place probe and compare it with the same schema under
  one minimally aligned place-object prompt to isolate the prompt/schema
  mismatch without changing the schema or token budget.

## Provider Migration Step 4A.2W - Minimal Place Prompt Alignment

- Added the authorized diagnostic-only `userMessage` option to
  `runGroqStrictCapabilitySmoke`. Omitting it retains the exact historical user
  message; no production route or caller supplies the option. Mocked full-body
  comparison proves an override changes only `messages[1].content`, while
  existing schema and validator overrides continue to work.
- Reused the committed Step-4A.2V nullable-enum control and exact minimal
  `specific_place` schema. Probe B used the historical prompt. Probe C used the
  byte-identical schema and changed only the synthetic user-message content.
  The aligned prompt is longer, so semantic alignment and input tokenization
  cannot be separated by this experiment.
- Added offline coverage for committed fixture recovery, schema fingerprints,
  A/B schema-only differences, the exact B/C message-only difference, locked
  provider settings, infrastructure stop conditions, three-call accounting,
  diagnostic parsing, and sanitization without persisted prompt text.
- Made exactly three sequential live requests with no retries. Probe A passed
  with HTTP 200, `stop`, and usage 217/131/348. Probe B reproduced HTTP 400
  `invalid_request_error` / `json_validate_failed` using the historical prompt.
  Probe C returned the same HTTP 400 type/code under the aligned prompt.
- Probes B and C shared schema fingerprint `1f4a13a193a75838`. Probe B had an
  empty `failed_generation` and retained 7,161 of 8,000 tokens. Probe C's
  bounded failure summary explicitly indicated completion-token exhaustion
  before a valid document, with 6,642 tokens remaining and an eleven-second
  reset. Neither error returned parseable content, usage counts, or a finish
  reason.
- Classified the result as the brief's both-fail outcome. Prompt alignment did
  not correlate with successful generation under the fixed 256-token budget,
  and the minimal place schema remains unvalidated. Nested-structure handling,
  prompt interaction, completion capacity, and provider variability remain
  possible contributors; no single cause is proven.
- Preserved prior reports and wrote exactly three sanitized records for three
  calls to `/tmp/groq-strict-schema-phase4.jsonl` under run identifier
  `step4a2w-phase4-run-1`.
- Preserved `/api/ai-model` on Groq and `/api/ai-itinerary` on OpenRouter. No
  final wire schema, shared contract, final route, frontend, Convex,
  dependency, or itinerary-generation behavior changed.
- Final verification passed: 214 offline tests with 11 opt-in tests skipped,
  ESLint, strict TypeScript, the Next.js 16.3.2 production build, and whitespace
  validation for tracked and newly added files.

Next:
- Do not advance to the complete place `anyOf`. If separately authorized, run
  a single-variable completion-budget differential for the identical aligned
  minimal-place request, using the failed 256-token request as the control and
  one cautiously increased budget as the candidate.

## Provider Migration Step 4A.2X - Minimal Place Completion-Budget Differential

- Reused the exact committed Step-4A.2W nullable-enum control, aligned prompt,
  and minimal `specific_place` schema. The candidate schema fingerprint
  remained `1f4a13a193a75838`; no schema, prompt, model, schema-name, strict-mode,
  timeout, retry, reasoning, temperature, tool, streaming, or invocation
  setting changed between the aligned candidates.
- The existing diagnostic helper already supported an isolated
  `maxCompletionTokens` override, so no production adapter change was needed.
  Added mocked complete-request comparison proving that omitting the override
  retains 256 and that the 512 request differs only at
  `max_completion_tokens`.
- Added offline fixture-recovery, fingerprint, complete-request differential,
  validator, stop-sequence, three-call ceiling, diagnostic completeness,
  accounting, and redaction coverage. Ordinary tests keep the live Phase-5
  harness disabled.
- Made exactly three sequential live requests with zero retries. Probe A passed
  with HTTP 200, `stop`, and usage 217/111/328. Probe B reproduced HTTP 400
  `invalid_request_error` / `json_validate_failed` at 256 tokens, with no
  parseable output, finish reason, or usage counts. Its `failed_generation`
  was present but empty and did not independently expose an exhaustion marker;
  7,144 of 8,000 rate-limit tokens remained with a seven-second reset.
- Probe C used the byte-identical aligned prompt and schema with only the
  completion budget increased to 512. It passed with HTTP 200, `stop`, and
  usage 363/246/609. The output parsed, satisfied the full experimental schema,
  used the correct `specific_place` discriminator, and included every required
  field.
- This Case-A result demonstrates that the exact minimal-place schema is usable
  under the tested 512-token configuration and makes completion capacity a
  plausible contributor to the earlier generation failure. It does not prove
  that 512 was necessary or that completion exhaustion solely caused the
  original Step-4A.2R failure because independent model calls can vary.
- Preserved all earlier reports and wrote exactly three sanitized records for
  three calls to `/tmp/groq-strict-schema-phase5.jsonl` under run identifier
  `step4a2x-phase5-run-1`.
- Preserved `/api/ai-model` on Groq and `/api/ai-itinerary` on OpenRouter. No
  production adapter, final wire schema, shared contract, route, frontend,
  Convex, dependency, or itinerary-generation behavior changed.
- Final verification passed: 221 offline tests with 12 opt-in tests skipped,
  ESLint, strict TypeScript, the Next.js 16.3.2 production build, tracked and
  newly added file whitespace validation, and source/evidence secret checks.

Next:
- If separately authorized, validate the full three-variant place `anyOf` with
  the exact isolated methodology and an evidence-backed 512-token budget. Do
  not run a full final-itinerary request or change production routing yet.

## Provider Migration Step 4A.2Y - Full Three-Variant Place anyOf Validation

- Reused the exact accepted Step-4A.2X aligned `specific_place` fixture as the
  control, including schema fingerprint `1f4a13a193a75838`, the committed
  aligned prompt, strict mode, and 512 completion tokens.
- Derived the candidate directly from
  `itinerary[].activities[].place` in the exported Groq final wire schema. The
  exact `anyOf` retains the closed `specific_place`, `generic_activity`, and
  `transport` branches; all six branch properties remain required, the latter
  two require `name: null`, and all four hint properties remain nullable.
- The candidate root preserved `ok`, the nullable-enum `message`, required
  `place`, and the closed-object constraint. Its deterministic fingerprint is
  `da1a8dda005763d4`.
- Added offline provenance, all-branch representative validation, invalid
  discriminator/name/required-field/extra-property rejection, complete mocked
  SDK request comparison, two-call stop behavior, diagnostic accounting, and
  redaction coverage. The complete request bodies differ only at
  `response_format.json_schema.schema.properties.place`.
- Made exactly two sequential live requests with zero retries. Probe A passed
  with HTTP 200, `stop`, selected `specific_place`, and usage 363/216/579.
  Probe B also passed with HTTP 200, `stop`, selected `specific_place`, and
  usage 548/268/816. Both outputs parsed and passed their complete runtime
  validators; neither returned an error or `failed_generation`.
- Classified Probe B as `FULL_PLACE_ANYOF_ACCEPTED`. This demonstrates that the
  exact complete union can generate one valid observed `specific_place`
  response. It does not establish live generation coverage for
  `generic_activity` or `transport`.
- Preserved all earlier reports and wrote exactly two sanitized records for two
  calls to `/tmp/groq-strict-schema-phase6.jsonl` under run identifier
  `step4a2y-phase6-run-1`.
- Preserved `/api/ai-model` on Groq and `/api/ai-itinerary` on OpenRouter. No
  production adapter, final wire schema, shared contract, route, frontend,
  Convex, dependency, or itinerary-generation behavior changed.
- Final verification passed: 229 offline tests with 13 opt-in tests skipped,
  ESLint, strict TypeScript, the Next.js 16.3.2 production build, tracked and
  newly added file whitespace validation, and source/evidence secret checks.

Next:
- If separately authorized, validate `generic_activity` and `transport` as two
  isolated full-union requests with exact branch-aligned synthetic prompts.
  Do not advance to activity wrappers or full itinerary generation yet.

## Provider Migration Step 4A.2Z - Remaining Place Variants Validation

- Reused the exact accepted Phase-6 complete place union for both requests,
  preserving fingerprint `da1a8dda005763d4`, strict mode, 512 completion
  tokens, the historical system message, omitted temperature/reasoning fields,
  a 30-second timeout, and zero SDK retries.
- Added the exact authorized synthetic prompts for `generic_activity` and
  `transport`. Complete mocked SDK request comparison proves that the two
  requests differ only at `messages[1].content`.
- Added offline provenance, fingerprint, representative-response, wrong-branch,
  invalid-discriminator/name, missing-field, unexpected-property, transport
  hint, stop-rule, diagnostic accounting, and redaction coverage. Ordinary
  tests keep the Phase-7 live harness disabled.
- Made exactly two sequential live requests with zero retries. The
  `generic_activity` probe passed with HTTP 200, `stop`, the requested/generated
  branch `generic_activity`, and usage 546/289/835. The `transport` probe passed
  with HTTP 200, `stop`, the requested/generated branch `transport`, and usage
  550/285/835.
- Both responses parsed and passed their full-union runtime validators. Neither
  produced a provider error, rate-limit signal, or `failed_generation`.
- Combined with Step 4A.2Y, every exact place-union branch now has at least one
  successful live generation under the 512-token configuration. This validates
  the place union but not the surrounding activity or complete itinerary wire
  schema.
- Preserved all earlier reports and wrote exactly two sanitized records for two
  calls to `/tmp/groq-strict-schema-phase7.jsonl` under run identifier
  `step4a2z-phase7-run-1`.
- Preserved `/api/ai-model` on Groq and `/api/ai-itinerary` on OpenRouter. No
  production adapter, final wire schema, shared contract, route, frontend,
  Convex, dependency, or itinerary-generation behavior changed.
- Final verification passed: 237 offline tests with 14 opt-in tests skipped,
  ESLint, strict TypeScript, the Next.js 16.3.2 production build, tracked and
  newly added file whitespace validation, and source/evidence secret checks.

Next:
- In a separately authorized milestone, verify the complete final wire schema,
  normalization, application runtime validation, and one-day request budget
  offline, then run one carefully budgeted one-day Groq final-generation test.
  Preserve OpenRouter production routing until that end-to-end test succeeds.
- After full generation works, empirically test multiple trip durations and
  repeatability under a separate live budget before changing the current
  duration maximum anywhere in the application.

## 2026-10-08 — Step 4A.3 full final schema and one-day validation

- Started from clean `main` checkpoint `4e14beb` (`update-4a.2z`).
- Added an isolated realistic one-day Dhaka to Cox's Bazar wire fixture with
  two hotels and transport, `specific_place`, and `generic_activity` activity
  branches. A dependency-free test validator applies the actual exported Groq
  wire schema rather than a copied replacement.
- Audited the complete wire schema: 8 closed object nodes, 3 `anyOf` branches,
  maximum measured schema depth 8, 2,960 serialized bytes, no unsupported
  project keywords, and no mismatch between declared properties and required
  keys. Nullable wire fields and all three place discriminators remain
  unchanged.
- Verified offline that schema validation, null normalization, the canonical
  application parser, exact one-day duration validation, forbidden-metadata
  rejection, and the existing storage transformation all work without a
  shared contract, Convex, or production route change.
- Measured the prompt at 1,842 bytes (about 461 tokens), the schema at 2,960
  bytes (about 740 tokens), and the representative output at 2,101 bytes
  (about 526 tokens), using a clearly labeled four-bytes-per-token heuristic.
  The estimated request input including overhead was 1,401 tokens.
- Kept the production default one-day completion budget at 1,700. Selected the
  existing test-only override at 3,500 tokens because previous small GPT-OSS
  strict responses consumed materially more completion tokens than their
  visible JSON and 1,700 was therefore borderline. Estimated input plus the
  selected cap was 4,901 tokens, leaving 3,099 tokens below the documented and
  previously observed 8,000 TPM Free Plan limit.
- Replaced the old live final harness's model-list precheck with a separately
  gated, exactly-one-call test. It uses the existing isolated
  `runGroqFinalItinerary`, its 90-second timeout, zero SDK retries, the complete
  production wire schema, and no OpenRouter fallback. The report writer refuses
  to overwrite an existing report and persists no messages or model response.
- After the full offline gate passed, made exactly one authorized Groq request
  with no retry. The provider returned HTTP 400 after 4,778 ms with safe type
  `invalid_request_error` and normalized code `request_rejected`; there was no
  finish reason, response content, or usage object. Rate-limit headers reported
  an 8,000-token limit, 6,559 remaining, and an 11-second reset.
- Because generation never began, JSON parsing, normalization, application
  validation, duration validation, output-content checks, and storage
  compatibility could not be demonstrated live. The adapter intentionally
  discarded the provider's raw message, so no narrower schema path or provider
  body code is available without a separately authorized diagnostic change.
- Wrote exactly one sanitized record to
  `/tmp/groq-final-one-day-validation.jsonl` under run identifier
  `step4a3-one-day-run-1`. No API key, authorization header, raw reasoning,
  prompt, complete response, or personal data was persisted.
- Preserved `/api/ai-model` on Groq and `/api/ai-itinerary` on OpenRouter. No
  production adapter, wire schema, shared contract, route, frontend, Convex,
  dependency, or application behavior changed.
- Final post-run verification passed: 246 offline tests with 14 opt-in tests
  skipped, ESLint, strict TypeScript, the Next.js 16.3.2 production build,
  tracked and newly added file whitespace checks, and a configured-secret value
  scan. The live opt-in was disabled for these checks, so they made no further
  provider requests.

Result:
- `PROVIDER_REQUEST_REJECTED`. Step 4A.3 does not establish successful one-day
  final generation and does not justify a production final-route migration or
  a multi-duration reliability benchmark yet.

Next:
- In a separately authorized diagnostic milestone, capture only the provider's
  safe structured error code and schema/property path for this full-schema
  HTTP 400, without persisting its message or making automatic retries. Use
  that evidence to choose the smallest isolated correction or comparison.

## 2026-10-08 — Step 4A.3A full final HTTP 400 diagnostic

- Started from clean `main` checkpoint `a3feb32` (`update-4a.3`) with the
  Step 4A.3 evidence preserved.
- Confirmed from the installed OpenAI SDK that provider HTTP errors retain the
  structured Groq error body on `APIError.error` and expose top-level `status`,
  `type`, `code`, and `param`. The existing `normalizeGroqError` path retained
  status, an allowlisted type, rate-limit headers, and a broad category but
  discarded the provider code, parameter, schema path, and any safe indication
  of completion exhaustion.
- Added an optional local diagnostic observer as the third argument to the
  existing isolated `runGroqFinalItinerary`. It receives only newly constructed
  allowlisted metadata after an SDK error; the raw error never leaves the
  adapter. Observer exceptions are ignored so existing return behavior remains
  unchanged. No production route supplies the observer.
- Provider codes and request parameters use exact allowlists. Schema paths must
  contain only known final-schema and JSON-Schema tokens. Arbitrary messages
  are discarded after transient classification/path inspection.
  `failed_generation` content is never returned, logged, or persisted; it is
  inspected only to produce presence and completion-exhaustion booleans.
- Proved offline that the reproduction request is byte-structure equivalent at
  the application object level to Step 4A.3: same model, messages, complete
  exported schema, schema name, strict mode, temperature 0.4, 3,500 completion
  tokens, omitted reasoning settings, 90-second timeout, zero retries, and the
  same `chat.completions.create(...).withResponse()` invocation. The observer
  adds no outgoing request field.
- Added mocked coverage for safe structured extraction, restrictive embedded
  schema-path extraction, missing-field representation, arbitrary code/path/
  parameter rejection, secret/reasoning/failed-content discard, unchanged
  normalized failures, observer failure isolation, exact request equivalence,
  one-record persistence, and report parsing.
- After all offline gates passed, made exactly one authorized reproduction with
  no precheck, retry, or fallback. It unexpectedly succeeded with HTTP 200,
  finish reason `stop`, 1,193 input tokens, 1,551 output tokens, 2,744 total
  tokens, and 2,237 ms latency. Rate-limit headers reported 8,000 TPM, 6,571
  remaining, and an 11-second reset.
- The successful strict response passed JSON parsing, strict-wire acceptance,
  null normalization, the canonical application parser, exact one-day duration
  validation, and the existing storage transformation. Exactly one itinerary
  day was produced. The complete generated itinerary was not persisted.
- Wrote exactly one sanitized record to
  `/tmp/groq-final-400-diagnostic.jsonl` under run identifier
  `step4a3a-final-400-run-1`. The record contains no prompt, response body,
  provider message, `failed_generation`, reasoning, credential, or personal
  data.
- The prior Step 4A.3 HTTP 400 cause remains `UNKNOWN` because its detailed
  error was discarded and the exact single reproduction succeeded. The success
  shows that the request and full strict schema are not deterministically
  rejected; it does not prove repeatable reliability.
- Preserved `/api/ai-model` on Groq and `/api/ai-itinerary` on OpenRouter. No
  schema, shared contract, frontend, Convex, dependency, model, prompt, budget,
  timeout, retry behavior, or production response changed.
- Final post-run verification passed: 255 offline tests with 14 opt-in tests
  skipped, ESLint, strict TypeScript, the Next.js 16.3.2 production build,
  tracked and newly added file whitespace checks, source/report secret checks,
  and production-route isolation checks. The live flag was disabled, so these
  checks made no additional provider requests.

Result:
- `SUCCESSFUL_GENERATION` for the one authorized Step 4A.3A reproduction.
  The historical Step 4A.3 HTTP 400 remains unclassified beyond its previously
  observed generic request rejection.

Next:
- Retain the safe diagnostic observer for a separately authorized one-day
  repeatability milestone. Do not change the schema or move to `strict: false`
  based on one historical failure followed by one successful exact reproduction.

## 2026-10-08 — Step 4A.3B one-day final-itinerary repeatability baseline

- Started from clean `main` checkpoint `27e435a` (`update-4a.3a`) with the
  Step 4A.3 and Step 4A.3A evidence files preserved at one record each.
- Added only test-side repeatability utilities and a separately gated live
  harness. No production adapter, route, schema, contract, prompt, model,
  completion budget, timeout, retry behavior, frontend, Convex code, or
  dependency changed.
- Proved offline that every repeatability attempt uses the exact established
  Step 4A.3A request: `openai/gpt-oss-20b`, the complete exported final wire
  schema named `groq_final_itinerary_wire_response`, strict mode, the same two
  messages and one-day input, temperature 0.4, 3,500 completion tokens, no
  reasoning settings, a 90-second timeout, and zero SDK retries.
- The harness requires explicit opt-in, runs sequentially, caps attempts at
  three, waits 75 seconds between eligible request starts, stops on blocking
  provider/quota conditions, and persists one sanitized record immediately
  after each attempted call. Ordinary tests keep the live harness disabled.
- Made exactly three authorized Groq requests with no preflight, retry,
  fallback, concurrent request, Convex write, or longer-duration generation.
  The durable report contains exactly three records at
  `/tmp/groq-final-one-day-repeatability.jsonl` under run identifier
  `step4a3b-one-day-repeatability-run-1`.
- Attempt 1 returned HTTP 400 after 6,154 ms with provider type
  `invalid_request_error`, code `json_validate_failed`, and a present but
  unpersisted `failed_generation` field. No safe parameter or schema path was
  supplied, and no explicit completion-exhaustion or unsupported-schema signal
  was found. Rate-limit metadata reported 8,000 TPM, 6,477 remaining, and a
  12-second reset.
- Attempt 2 returned HTTP 200 with finish reason `stop`, usage
  1,193/1,907/3,100 input/output/total tokens, and 2,842 ms latency. The full
  strict-response path, normalization, application parser, sequential one-day
  duration validation, and storage transformation all passed. Rate-limit
  metadata reported 8,000 TPM, 6,544 remaining, and an 11-second reset.
- Attempt 3 returned HTTP 200 with finish reason `stop`, usage
  1,193/1,791/2,984 input/output/total tokens, and 2,283 ms latency. It passed
  the same complete validation and storage pipeline. Rate-limit metadata
  reported 8,000 TPM, 6,569 remaining, and an 11-second reset.
- The controlled sample therefore produced two full-pipeline successes from
  three requests. This is preliminary evidence that the unchanged one-day
  request can succeed repeatedly, but the 66.7% observed sample result is not a
  general reliability estimate and does not support a 90% reliability claim.
- The new failure is directly classified as a stochastic JSON-generation
  validation failure for this observation, not deterministic schema rejection,
  rate limiting, authentication failure, or provider outage. The original
  Step 4A.3 HTTP 400 remains historically unclassified because its detailed
  provider error was discarded before the diagnostic observer existed.
- Preserved `/api/ai-model` on Groq and `/api/ai-itinerary` on OpenRouter. The
  result does not justify final-route integration or schema/strict-mode/budget
  changes.

Result:
- `PRELIMINARY_REPEATABILITY_MIXED`: two of three new controlled requests
  completed the full one-day pipeline, while one independently failed with
  `json_validate_failed` under the byte-structure-equivalent request.

Next:
- The one-day request has enough preliminary success evidence to begin a
  separately authorized, cautious multi-duration screening benchmark, but the
  benchmark must treat generation failures separately from rate limits and
  must revisit one-day repeatability alongside higher durations. Production
  Groq final-route integration remains premature.

## 2026-10-08 — Step 4A.4A Groq Free API duration feasibility screening

- Started from clean `main` checkpoint `1d8c0d6` (`update-4a.3b`) with all
  Step 4A.3, 4A.3A, and 4A.3B evidence preserved.
- Confirmed the isolated Groq final generator still uses
  `min(4800, 1200 + durationDays * 500)`, producing default completion budgets
  of 1,700/2,200/2,700/3,700 for 1/2/3/5 days. The one-day default was already
  below two prior successful completion counts and is now also below the new
  2,914-token one-day observation. Production defaults were not changed.
- Retained the proven 3,500-token one-day experimental cap and added 550 tokens
  per extra requested day for test-only budgets of 3,500/4,050/4,600/5,700.
  The increment approximates one complete representative day's visible JSON,
  while the one-day base retains room for the model's variable reasoning and
  generation overhead.
- The complete schema plus prompt estimate remained 1,401 input tokens for all
  four one-digit durations. Estimated maximum request sizes were
  4,901/5,451/6,001/7,101 tokens, leaving 3,099/2,549/1,999/899 tokens under the
  observed 8,000 TPM limit. The five-day plan retained the required minimum
  800-token planning margin.
- Added valid complete 1/2/3/5-day offline fixtures. Every fixture passed the
  exported strict wire schema, null normalization, canonical application
  parser, exact sequential-duration validator, day/activity structure checks,
  forbidden metadata checks, coherence checks, and storage transformation.
- Added a separately gated test-only live harness capped at four sequential
  calls. It uses the real adapter, schema, prompt builder, validators, storage
  transformation, safe error observer, 90-second timeout, zero SDK retries,
  and at least 75 seconds between request starts. It stops expansion on known
  capacity, authentication, rate-limit, schema, timeout, or provider blockers.
- Made exactly four authorized provider requests in order: one, two, three,
  and five days. No hidden preflight, retry, OpenRouter fallback, Convex write,
  production-route call, or concurrent request occurred.
- The one-day request passed the full pipeline with HTTP 200, `stop`, usage
  1,193/2,914/4,107 input/output/total tokens, and 3,854 ms latency. It produced
  exactly one valid sequential day and retained 6,574 of 8,000 rate-limit
  tokens with an eleven-second reset.
- The two-day request passed the full pipeline with HTTP 200, `stop`, usage
  1,193/1,572/2,765 tokens, and 2,645 ms latency. It produced exactly two valid
  sequential days and retained 3,893 rate-limit tokens with a 31-second reset.
- The three-day request passed the full pipeline with HTTP 200, `stop`, usage
  1,193/3,163/4,356 tokens, and 4,972 ms latency. It produced exactly three
  valid sequential days and retained 6,546 rate-limit tokens with an
  eleven-second reset.
- The five-day request returned HTTP 400 `invalid_request_error` /
  `json_validate_failed` after 4,967 ms. `failed_generation` was present but
  not persisted. No safe parameter, schema path, completion-exhaustion signal,
  unsupported-schema signal, finish reason, or usage counts were available.
  Rate-limit headers showed 3,644 tokens remaining and a 33-second reset, so
  this was not classified as rate limiting.
- The one-, two-, and three-day candidates are empirically feasible because
  each produced one full-pipeline success. Five days is not yet demonstrated,
  but its single stochastic generation failure does not prove incompatibility
  or a duration maximum. The 1,572-to-3,163 completion-token range across
  successful durations also shows that token use was not monotonic with days.
- Wrote exactly four sanitized records for four calls to
  `/tmp/groq-final-duration-screening-step4a4a.jsonl` under run identifier
  `step4a4a-duration-screening-run-1`. No prompt, response body, full itinerary,
  provider message, reasoning trace, credential, or authorization data was
  persisted.
- Preserved `/api/ai-model` on Groq and `/api/ai-itinerary` on OpenRouter. No
  production adapter, default budget, schema, contract, route, frontend,
  duration limit, Convex code, or dependency changed.

Result:
- `FEASIBLE_THROUGH_THREE_DAYS_IN_SINGLE_SCREEN`: 1, 2, and 3 days each passed
  once. The five-day observation was a non-exhaustion `json_validate_failed`
  failure and remains inconclusive.

Next:
- In a separately authorized milestone, test the missing four-day bridge and
  then run targeted repeatability around the highest promising neighboring
  durations. If four days succeeds, compare three and four days repeatedly; if
  it fails, establish three-day repeatability with two days as a control. Do
  not set a user-facing maximum or cut over the final route from this screen.

## 2026-10-09 — Step 4A.4B status (partial) and final itinerary Groq cutover

Branch: `fix/ai-itinerary-groq-cutover` (from clean `main` at `c86ca29`).

Step 4A.4B status (partial, recorded retroactively):
- Commit `c86ca29` (`update-4a.4b(partial)`) added only offline test-side work: the
  targeted duration repeatability helper
  (`tests/helpers/groq-final-targeted-repeatability.ts`), its offline tests
  (`tests/groq-final-targeted-repeatability.test.ts`), and a separately gated live
  harness (`tests/live-groq-final-targeted-repeatability.test.ts`, report path
  `/tmp/groq-final-targeted-repeatability-step4a4b.jsonl`).
- No 4A.4B live results were recorded in this repository, so no four-day bridge
  or three-day versus four-day repeatability conclusion exists. The 4A.4A result
  (1, 2, and 3 days passed once; one five-day `json_validate_failed`) is the
  latest duration evidence.

Cutover (this branch):
- Diagnosis: production `/api/ai-itinerary` called OpenRouter, which failed with
  HTTP 402 (`provider_error`, surfaced as HTTP 502). The client discarded the
  server error code and showed one generic message.
- `lib/ai/groq.ts`: `runGroqFinalItinerary` now sends
  `groqFinalItineraryWireSchema` with `strict: false` (the `/api/ai-model`
  pattern), reads an optional `GROQ_ITINERARY_MODEL` with fallback to
  `GROQ_MODEL`, and performs at most one retry after HTTP 400
  `json_validate_failed` (without an exhaustion signal), invalid JSON, or schema
  validation failure. It never retries 401, 402, 429, timeout, abort,
  truncation, or empty responses, and skips the retry when the caller signal is
  already aborted. Request `maxRetries: 0` disables the retry; the live Groq
  harnesses use it so their exact-request-count guarantees still hold. The
  wire normalizer, `parseFinalItineraryResponse`, and `validateItineraryDuration`
  remain mandatory. The token budget stays `min(4800, 1200 + 500 * days)`.
- `lib/ai/final-itinerary-prompt.ts` (new): provider-specific prompts. The Groq
  prompt demands JSON-only output with every nullable wire key present and asks
  for concise output on trips of five or more days.
- `lib/ai/final-itinerary-provider.ts` (new): `AI_ITINERARY_PROVIDER` resolution
  (`groq` default, `openrouter` rollback, no automatic fallback) and the mapping
  from provider failures to safe envelope codes and HTTP statuses.
- `lib/ai/openrouter.ts`: failures now carry a sanitized `httpStatus` so 402 and
  429 are distinguishable. `lib/ai/itinerary.ts` adds `provider_rate_limited` and
  `provider_billing_error` to the envelope error codes.
- `app/api/ai-itinerary/route.ts`: exports `maxDuration = 60`, uses a
  55-second combined deadline plus `request.signal`, routes by provider, and
  maps 402 -> 502 `provider_billing_error`, 429 -> 429 `provider_rate_limited`,
  timeout/abort -> 504 `provider_timeout`, preserving the other codes.
- Client: `use-create-trip-controller.ts` now parses the structured
  `{ error, code }` envelope on non-2xx responses (falling back to HTTP status
  for non-JSON platform errors) and `final-itinerary-error.ts` shows tailored,
  user-safe retry messages. The confirmed brief is always preserved.
- Tests: updated `tests/groq-final.test.ts` and `tests/ai-itinerary-route.test.ts`,
  and added `tests/ai-itinerary-route-groq-retry.test.ts` (real Groq adapter with
  a mocked SDK) and `tests/final-itinerary-error.test.ts`. All are mocked, so
  `npm test` makes no live provider calls.
- Docs: updated `ARCHITECTURE.md`, `DECISIONS.md`, and `ENVIRONMENT.md`
  (`AI_ITINERARY_PROVIDER`, optional `GROQ_ITINERARY_MODEL`, `ARCJET_KEY` removed
  and unused).
- Not touched: Convex schema, Clerk auth, Geoapify, Leaflet, dependencies.

Next:
- Run the manual smoke test (1-day and 3-day trips in `/create-trip`) with the
  Groq default, then set `AI_ITINERARY_PROVIDER` in Vercel only if rollback to
  OpenRouter is ever needed.


## 2026-12-23 — Multi-Provider Chunked Itinerary Engine (Step 1 of 3: Dynamic 5-Provider Pool)

Branch: `feat/multi-provider-chunked-itinerary` (from clean `main` at `442e72e`).

Completed in Step 1:
- Added server-only `lib/ai/provider-pool.ts` implementing dynamic multi-provider
  slot discovery (`getConfiguredPoolProviders`), deterministic round-robin
  candidate rotation with optional `preferredProvider` priority hints
  (`orderPoolCandidates`), safe markdown code-fence stripping
  (`stripJsonCodeFences`), and resilient JSON execution
  (`runPooledJsonCompletion`) using the existing `openai` SDK with zero new
  dependencies.
- Supported OpenAI-compatible free-tier pool providers auto-enabled solely when
  their required server environment variables are non-empty:
  `gemini` (plus optional distinct `gemini-fallback` slot via
  `GEMINI_FALLBACK_MODEL`), `groq` (`max_completion_tokens`), `openrouter`
  (without `provider.require_parameters`), `cloudflare` (`CLOUDFLARE_ACCOUNT_ID`
  + `CLOUDFLARE_API_KEY`), `cohere`, and optional `huggingface`.
- Enforced single-attempt-per-slot bounding, immediate stop on caller
  `AbortSignal`, runtime validation via caller `validate(parsed)`, sanitized
  per-attempt diagnostics (`{ provider, slotId, model, status?, code }`), and
  typed `ProviderPoolError` aggregate error codes (`configuration_error`,
  `provider_rate_limited`, `provider_timeout`, `provider_billing_error`,
  `provider_error`) with zero secret/header/body leakage.
- Added 12 deterministic unit tests in `tests/provider-pool.test.ts` (zero live
  network calls) and documented the new server-only environment variable names
  in `docs/ENVIRONMENT.md`.
- Left Convex, Clerk, Geoapify, Leaflet, `/api/ai-model`, and `/api/ai-itinerary`
  untouched pending Step 2 and Step 3 integration.


## 2026-12-23 — Multi-Provider Chunked Itinerary Engine (Step 2 of 3: Chunked Outline & Day-Slice API Routes)

Branch: `feat/multi-provider-chunked-itinerary` (on top of Step 1 commit `c4085ae`).

Completed in Step 2:
- Added pure, client-and-server-safe `lib/ai/itinerary-chunks.ts` defining:
  - `OutlineRequest` (`parseOutlineRequest`, bounding `durationDays` to `1..10`)
    and `ItineraryOutlineResponse` (`validateItineraryOutlineResponse`, reusing
    canonical `parseFinalItineraryResponse` rules for `travelPlan`, `summary`,
    `hotels`, and optional `practicalNotes`, strictly rejecting coordinates,
    provider place IDs, image URLs, and ratings, plus validating sequential
    `1..durationDays` `dayOutlines`).
  - `ChunkRequest` (`parseChunkRequest`, enforcing `1 <= startDay <= endDay <= durationDays <= 10`,
    max 2 days per chunk, matching `dayOutlines` for the slice, and deduplicated
    `usedPlaceNames`) and `ItineraryChunkResponse`
    (`validateItineraryChunkResponse`, delegating canonical `ItineraryDay`
    activity/place validation to `parseFinalItineraryResponse` and enforcing
    sequential `startDay..endDay` coverage).
  - Pure slice planner (`planItineraryChunkSlices`), place-name extractor
    (`extractUsedPlaceNamesFromDays`), response envelope parsers
    (`parseOutlineResponseEnvelope`, `parseChunkResponseEnvelope`), prompt
    builders (`buildOutlinePrompts`, `buildChunkPrompts`), and pure final
    assembler (`assembleChunkedItinerary`) verified through
    `parseFinalItineraryResponse` and `validateItineraryDuration`.
- Added Clerk-authenticated server routes:
  - `app/api/ai-itinerary/outline/route.ts` (`maxDuration = 60`,
    `preferredProvider: "gemini"`, `preferredSlotIndex: 0`,
    `maxOutputTokens: 2200`, `perAttemptTimeoutMs: 20000`, `request.signal`).
  - `app/api/ai-itinerary/chunk/route.ts` (`maxDuration = 60`, round-robin
    `preferredSlotIndex: chunkIndex + 1`, no pinned provider,
    `maxOutputTokens: 2400`, `perAttemptTimeoutMs: 20000`, `request.signal`).
  - Clean `ProviderPoolError` mapping to HTTP status and user-safe `{ error, code }`
    envelopes with zero raw provider leakage.
- Preserved existing `app/api/ai-itinerary/route.ts`, `lib/ai/contract.ts`,
  Convex, Clerk, Geoapify, Leaflet, `/api/ai-model`, and all frontend components
  untouched pending Step 3.
- Added deterministic mocked Vitest suites in `tests/itinerary-chunks.test.ts`
  and `tests/ai-itinerary-chunked-routes.test.ts` (zero live provider calls).


## 2026-12-23 — Multi-Provider Chunked Itinerary Engine (Step 3 of 3: Client Orchestrator, Partial Retry & 1–10 Day UX)

Branch: `feat/multi-provider-chunked-itinerary` (on top of Step 2 commit `710b5ba`).

Completed in Step 3:
- Aligned `/create-trip` duration UX and validation to `1..10` days in
  `components/create-trip/create-trip-flow.ts` and
  `components/create-trip/generative-ui.tsx` (quick presets `1, 3, 5, 7, 10`
  days, stepper + numeric input bounded `1..10` with `"Up to 10 days supported"`
  helper text, and clear inline validation when `> 10` days is entered).
- Added client chunked orchestrator `components/create-trip/chunked-generation.ts`
  and wired `components/create-trip/use-create-trip-controller.ts` to run
  `POST /api/ai-itinerary/outline` followed by sequential 1-to-2-day
  `POST /api/ai-itinerary/chunk` calls, reusing `planItineraryChunkSlices`,
  `extractUsedPlaceNamesFromDays`, `parseOutlineResponseEnvelope`,
  `parseChunkResponseEnvelope`, and `assembleChunkedItinerary` directly from
  `lib/ai/itinerary-chunks.ts`.
- Implemented `ChunkedGenerationCheckpoint` keyed by confirmed-brief fingerprint
  so partial failures preserve `partialOutline`, `access`, and completed day
  slices, display a clear resume note (e.g., `"Outline & Days 1–4 saved — Retry will resume from Days 5–6"`),
  resume strictly from the failed step on retry, guard against double-submit,
  abort/clear checkpoints on `Start Over` or brief edits, and pass the assembled
  `FinalItineraryResponse` into the existing idempotent Convex save and
  `/view-trip/[tripId]` redirect flow.
- Added truthful live step status and an accessible `role="progressbar"` in
  `components/create-trip/generative-ui.tsx`, surfaced live status in
  `components/create-trip/trip-preview-panel.tsx`, and fixed vertical clipping on
  both the left-panel action buttons and the 5-card trip brief summary row.
- Added deterministic mocked unit coverage in `tests/chunked-generation.test.ts`
  and updated `tests/create-trip-flow.test.ts`, `docs/ARCHITECTURE.md`,
  `docs/DECISIONS.md`, and `docs/PROGRESS.md` (zero live provider calls).
